require('dotenv').config();

const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const sharp = require('sharp');
const { Server } = require('socket.io');
const { db, run, get, all, migrate } = require('./db');
const { FOUNDER_EMAIL, ROLES, roleLevel, canAssignRole } = require('./roles');
const MESSAGE_REACTIONS = new Set(['👍', '❤️', '😂', '😮', '😢', '🙏']);

const app = express();
const server = http.createServer(app);
const port = Number(process.env.PORT || 3000);
const jwtSecret = process.env.JWT_SECRET || 'development-only-secret-change-me';
const webAppUrl = process.env.WEB_APP_URL || 'http://localhost:5173';
const corsOrigins = [...new Set([
  webAppUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim()).filter(Boolean),
])];
const smtpHost = String(process.env.SMTP_HOST || '').trim();
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpSecure = String(process.env.SMTP_SECURE || '').trim().toLowerCase() === 'true';
const smtpUser = String(process.env.SMTP_USER || '').trim();
const smtpPass = String(process.env.SMTP_PASS || '').trim();
const smtpFrom = String(process.env.SMTP_FROM || '').trim();
const emailTransport = smtpHost && smtpUser && smtpPass &&
    Number.isInteger(smtpPort) && smtpPort >= 1 && smtpPort <= 65535
  ? nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: { user: smtpUser, pass: smtpPass },
    })
  : null;

function smtpConfigurationError() {
  if (!smtpPass) {
    return 'SMTP_PASS فارغ. أضف كلمة مرور تطبيق Gmail إلى server/.env ثم أعد تشغيل السيرفر.';
  }
  if (!smtpHost || !smtpUser) {
    const missing = [
      !smtpHost && 'SMTP_HOST',
      !smtpUser && 'SMTP_USER',
    ].filter(Boolean);
    return `إعداد SMTP غير مكتمل. أضف ${missing.join(' و')} إلى server/.env.`;
  }
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    return 'قيمة SMTP_PORT غير صالحة في server/.env.';
  }
  return 'تعذر تهيئة SMTP. راجع إعدادات البريد في server/.env.';
}
const uploadsDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(uploadsDir));

app.get('/', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#075E54">
  <title>A_TECH_CHAT</title>
  <style>
    *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;
    background:#0B141A;color:#e9edef;font:16px Arial,sans-serif}
    main{width:min(92vw,540px);padding:38px;border:1px solid #26343c;border-radius:20px;
    background:#202C33;text-align:center;box-shadow:0 20px 60px #0005}
    h1{margin:0 0 12px;color:#25D366;font-size:32px}p{color:#c6d1d6;line-height:1.6}
    a{display:inline-block;margin:12px 0;padding:14px 26px;border-radius:28px;
    background:#25D366;color:#0B141A;text-decoration:none;font-weight:700}
    code{color:#8edfc1}
  </style>
</head>
<body>
  <main>
    <h1>A_TECH_CHAT</h1>
    <p>The chat API and Socket.io server are running.</p>
    <a href="${webAppUrl}">Open the app</a>
    <p>API health: <code>/api/health</code></p>
    <p>If the app does not open, start the Vite frontend with:<br>
      <code>cd D:\\A_TECH_CHAT\\web_app; npm run dev</code>
    </p>
  </main>
</body>
</html>`);
});

const allowedTypes = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/ogg',
]);
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, callback) => {
      callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    if (allowedTypes.has(file.mimetype.split(';')[0].toLowerCase())) callback(null, true);
    else callback(new Error('نوع الملف غير مدعوم'));
  },
});

function now() {
  return new Date().toISOString();
}

function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email },
    jwtSecret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url,
    coverUrl: row.cover_url || null,
    about: row.about || '',
    location: row.location || '',
    language: row.language || 'ar',
    role: row.role || 'user',
    roleLabel: ROLES[row.role || 'user']?.label || 'عضو',
    roleLevel: roleLevel(row.role),
    roleFrozen: Boolean(row.role_frozen),
    emailVerified: Boolean(row.email_verified),
    theme: row.theme || 'light',
    accentColor: row.accent_color || '#128c7e',
    isOnline: Boolean(row.is_online),
    lastSeen: row.last_seen,
  };
}

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'التوكن مطلوب' });
  try {
    req.auth = jwt.verify(token, jwtSecret);
    req.userId = Number(req.auth.sub);
    req.currentUser = await get('SELECT * FROM users WHERE id=?', [req.userId]);
    if (req.currentUser?.suspended_until &&
        new Date(req.currentUser.suspended_until).getTime() <= Date.now()) {
      await run('UPDATE users SET is_active=1,suspended_until=NULL WHERE id=?', [req.userId]);
      req.currentUser = await get('SELECT * FROM users WHERE id=?', [req.userId]);
    }
    if (!req.currentUser || !req.currentUser.is_active) {
      return res.status(401).json({ error: 'الحساب غير متاح' });
    }
    next();
  } catch (_error) {
    res.status(401).json({ error: 'التوكن غير صالح أو منتهي' });
  }
}

function requireRank(minimumLevel) {
  return (req, res, next) => {
    if (roleLevel(req.currentUser?.role) < minimumLevel || req.currentUser?.role_frozen) {
      return res.status(403).json({ error: 'رتبتك لا تسمح بهذا الإجراء أو تم تجميد صلاحياتها' });
    }
    next();
  };
}

const adminMiddleware = requireRank(3);

async function writeAdminLog(actor, action, target, details = '') {
  await run(
    'INSERT INTO admin_logs(actor_user_id,actor_email,action,target_user_id,target_email,details,created_at) VALUES(?,?,?,?,?,?,?)',
    [actor.id, actor.email, action, target?.id || null, target?.email || null, details, now()],
  );
}

function canManageTarget(actor, target) {
  return actor.id !== target.id && roleLevel(target.role) < roleLevel(actor.role);
}

function activeStatus(user) {
  return Boolean(user.is_active) &&
    (!user.suspended_until || new Date(user.suspended_until).getTime() <= Date.now());
}

async function permanentlyDeleteUser(actor, target) {
  const fileRows = await all(
    `SELECT file_url AS url FROM messages
     WHERE sender_id=? OR chat_id IN (SELECT id FROM chats WHERE created_by=?)
     UNION SELECT avatar_url AS url FROM users WHERE id=?`,
    [target.id, target.id, target.id],
  );
  const actorId = Number(actor.id);
  const targetId = Number(target.id);
  const timestamp = now();
  const ownedChats = `(SELECT id FROM chats WHERE created_by=${targetId})`;
  const emptyMemberChats = `(SELECT cm.chat_id FROM chat_members cm
    WHERE cm.user_id=${targetId}
      AND NOT EXISTS (SELECT 1 FROM chat_members other
        WHERE other.chat_id=cm.chat_id AND other.user_id!=${targetId}))`;
  const sql = `BEGIN IMMEDIATE;
    INSERT INTO admin_logs(actor_user_id,actor_email,action,target_user_id,target_email,details,created_at)
      SELECT a.id,a.email,'user_permanently_deleted',t.id,t.email,'permanent account removal','${timestamp}'
      FROM users a JOIN users t ON t.id=${targetId} WHERE a.id=${actorId};
    UPDATE messages SET reply_to=NULL
      WHERE reply_to IN (SELECT id FROM messages WHERE sender_id=${targetId}
        OR chat_id IN ${ownedChats} OR chat_id IN ${emptyMemberChats});
    DELETE FROM message_queue WHERE recipient_id=${targetId}
      OR chat_id IN ${ownedChats} OR chat_id IN ${emptyMemberChats};
    DELETE FROM calls WHERE caller_id=${targetId}
      OR chat_id IN ${ownedChats} OR chat_id IN ${emptyMemberChats};
    DELETE FROM user_reports WHERE reporter_id=${targetId} OR target_user_id=${targetId}
      OR reviewed_by=${targetId};
    DELETE FROM user_warnings WHERE issued_by=${targetId} OR target_user_id=${targetId};
    DELETE FROM announcements WHERE created_by=${targetId};
    DELETE FROM community_events WHERE created_by=${targetId};
    DELETE FROM otp_codes WHERE contact=(SELECT email FROM users WHERE id=${targetId});
    DELETE FROM messages WHERE sender_id=${targetId}
      OR chat_id IN ${ownedChats} OR chat_id IN ${emptyMemberChats};
    DELETE FROM chats WHERE created_by=${targetId};
    DELETE FROM chats WHERE id IN ${emptyMemberChats};
    DELETE FROM chat_members WHERE user_id=${targetId};
    UPDATE platform_settings SET updated_by=NULL WHERE updated_by=${targetId};
    DELETE FROM users WHERE id=${targetId};
    COMMIT;`;
  await new Promise((resolve, reject) => {
    db.exec(sql, (error) => {
      if (!error) return resolve();
      db.exec('ROLLBACK', () => reject(error));
    });
  });
  connectedUserDisconnect(targetId);
  for (const row of fileRows) {
    if (!row.url?.startsWith('/uploads/')) continue;
    const filePath = path.join(uploadsDir, path.basename(row.url));
    if (path.dirname(filePath) !== uploadsDir) continue;
    const references = await get(
      'SELECT (SELECT COUNT(*) FROM messages WHERE file_url=?) + (SELECT COUNT(*) FROM users WHERE avatar_url=?) AS count',
      [row.url, row.url],
    );
    if (references.count === 0 && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const thumbPath = `${filePath}.thumb.jpg`;
    if (references.count === 0 && fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
  }
}

function connectedUserDisconnect(userId) {
  for (const socket of io.sockets.sockets.values()) {
    if (socket.userId === userId) socket.disconnect(true);
  }
}

async function toggleMessageReaction(messageId, userId, emoji) {
  const isEmoji = emoji.length <= 32 &&
    /\p{Extended_Pictographic}/u.test(emoji) &&
    !/[\p{Letter}\p{Number}]/u.test(emoji);
  if (!MESSAGE_REACTIONS.has(emoji) && !isEmoji) {
    const error = new Error('التفاعل غير مدعوم');
    error.status = 400;
    throw error;
  }
  const message = await get('SELECT id,chat_id,is_deleted FROM messages WHERE id=?', [messageId]);
  if (!message || message.is_deleted) {
    const error = new Error('الرسالة غير موجودة');
    error.status = 404;
    throw error;
  }
  const member = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [message.chat_id, userId],
  );
  if (!member) {
    const error = new Error('لا يمكنك التفاعل مع رسالة خارج محادثاتك');
    error.status = 403;
    throw error;
  }
  const existing = await get(
    'SELECT emoji FROM message_reactions WHERE message_id=? AND user_id=?',
    [messageId, userId],
  );
  const active = existing?.emoji !== emoji;
  if (active) {
    await run(
      'INSERT OR REPLACE INTO message_reactions(message_id,user_id,emoji,created_at) VALUES(?,?,?,?)',
      [messageId, userId, emoji, now()],
    );
  } else {
    await run('DELETE FROM message_reactions WHERE message_id=? AND user_id=?', [messageId, userId]);
  }
  io.to(`chat:${message.chat_id}`).emit('message_reaction', {
    messageId, userId, emoji, active,
  });
  const reactions = await all(
    'SELECT user_id,emoji FROM message_reactions WHERE message_id=? ORDER BY created_at',
    [messageId],
  );
  return { active, reactions };
}

function hashOtp(contact, code) {
  return crypto.createHmac('sha256', jwtSecret)
    .update(`${contact}:${code}`)
    .digest('hex');
}

async function issueEmailVerification(user) {
  if (!emailTransport) {
    const error = new Error(smtpConfigurationError());
    error.status = 503;
    throw error;
  }
  const code = crypto.randomInt(100000, 1000000).toString();
  await run('DELETE FROM otp_codes WHERE contact=?', [user.email]);
  await run(
    'INSERT INTO otp_codes(contact,code,expires_at,attempts,created_at) VALUES(?,?,?,?,?)',
    [user.email, hashOtp(user.email, code), new Date(Date.now() + 10 * 60 * 1000).toISOString(), 0, now()],
  );
  try {
    await emailTransport.sendMail({
      from: smtpFrom || smtpUser,
      to: user.email,
      subject: 'A_TECH_CHAT - تأكيد البريد الإلكتروني',
      text: `رمز التحقق الخاص بك هو ${code}. تنتهي صلاحيته خلال 10 دقائق. لن تتمكن من تسجيل الدخول حتى تأكيد بريدك الإلكتروني.`,
      html: `<div dir="rtl" style="font-family:Arial,sans-serif"><h2>A_TECH_CHAT</h2><p>رمز تأكيد بريدك الإلكتروني:</p><strong style="font-size:30px;letter-spacing:8px">${code}</strong><p>ينتهي الرمز خلال 10 دقائق. لن تتمكن من تسجيل الدخول حتى تأكيد البريد. لا تشارك الرمز مع أحد.</p></div>`,
    });
  } catch (error) {
    await run('DELETE FROM otp_codes WHERE contact=?', [user.email]);
    error.status = 502;
    throw error;
  }
}

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'حاول مجددًا بعد 15 دقيقة' },
});
const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'محاولات كثيرة. حاول لاحقًا' },
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'محاولات تسجيل دخول كثيرة. حاول لاحقًا' },
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'محاولات تسجيل كثيرة. حاول لاحقًا' },
});
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chat-server' });
});

app.post('/api/auth/otp/request', otpRequestLimiter, async (req, res) => {
  const email = String(req.body.email || req.body.contact || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'أدخل بريدًا إلكترونيًا صالحًا؛ تحقق الهاتف يحتاج مزود SMS' });
  }
  const user = await get('SELECT * FROM users WHERE email=?', [email]);
  if (!user || user.email_verified) {
    return res.status(400).json({ error: 'تعذر إرسال رمز التحقق لهذا البريد' });
  }
  try {
    await issueEmailVerification(user);
    res.json({ ok: true, expiresInSeconds: 600 });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رسالة التحقق' });
  }
});

app.post('/api/auth/otp/verify', otpVerifyLimiter, async (req, res) => {
  const email = String(req.body.email || req.body.contact || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  if (!email || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'أدخل البريد ورمز التحقق المكوّن من 6 أرقام' });
  }
  const challenge = await get(
    'SELECT * FROM otp_codes WHERE contact=? ORDER BY id DESC LIMIT 1',
    [email],
  );
  if (!challenge || challenge.attempts >= 5 ||
      new Date(challenge.expires_at).getTime() < Date.now()) {
    await run('DELETE FROM otp_codes WHERE contact=?', [email]);
    return res.status(401).json({ error: 'رمز التحقق منتهي أو غير صالح؛ اطلب رمزًا جديدًا' });
  }
  const expected = Buffer.from(challenge.code, 'hex');
  const supplied = Buffer.from(hashOtp(email, code), 'hex');
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    await run('UPDATE otp_codes SET attempts=attempts+1 WHERE id=?', [challenge.id]);
    return res.status(401).json({ error: 'رمز التحقق غير صحيح' });
  }
  const user = await get('SELECT * FROM users WHERE email=?', [email]);
  if (!user || user.is_active !== 1) {
    return res.status(401).json({ error: 'الحساب غير متاح' });
  }
  await run('UPDATE users SET email_verified=1 WHERE id=?', [user.id]);
  await run('DELETE FROM otp_codes WHERE contact=?', [email]);
  const verifiedUser = await get('SELECT * FROM users WHERE id=?', [user.id]);
  res.json({ token: signToken(verifiedUser), user: publicUser(verifiedUser) });
});

app.post('/api/devices/register', authMiddleware, async (req, res) => {
  const publicKey = String(req.body.publicKey || '').trim();
  const identityKey = String(req.body.identityKey || '').trim();
  const deviceName = String(req.body.deviceName || 'Device').trim();
  if (!publicKey) return res.status(400).json({ error: 'المفتاح العام للجهاز مطلوب' });
  const result = await run(
    'INSERT INTO devices(user_id,device_name,public_key,identity_key,created_at) VALUES(?,?,?,?,?)',
    [req.userId, deviceName, publicKey, identityKey || null, now()],
  );
  res.status(201).json({ deviceId: result.id });
});

app.get('/api/devices/:userId', authMiddleware, async (req, res) => {
  const devices = await all(
    'SELECT id,device_name,public_key,identity_key,created_at FROM devices WHERE user_id=?',
    [Number(req.params.userId)],
  );
  res.json({ devices });
});

app.post('/api/messages/queue', authMiddleware, async (req, res) => {
  const recipientId = Number(req.body.recipientId);
  const chatId = Number(req.body.chatId);
  const encryptedPayload = String(req.body.encryptedPayload || '').trim();
  const nonce = String(req.body.nonce || '').trim();
  if (!recipientId || !chatId || !encryptedPayload) {
    return res.status(400).json({ error: 'بيانات الرسالة المشفرة غير مكتملة' });
  }
  const result = await run(
    'INSERT INTO message_queue(recipient_id,chat_id,encrypted_payload,nonce,status,created_at) VALUES(?,?,?,?,?,?)',
    [recipientId, chatId, encryptedPayload, nonce || null, 'pending', now()],
  );
  res.status(201).json({ queueId: result.id, status: 'pending' });
});

app.get('/api/messages/queue', authMiddleware, async (req, res) => {
  const queued = await all(
    `SELECT * FROM message_queue
     WHERE recipient_id=? AND status='pending'
     ORDER BY id ASC`,
    [req.userId],
  );
  res.json({ messages: queued });
});

app.post('/api/messages/queue/:queueId/delivered', authMiddleware, async (req, res) => {
  await run(
    "UPDATE message_queue SET status='delivered' WHERE id=? AND recipient_id=?",
    [Number(req.params.queueId), req.userId],
  );
  res.json({ ok: true });
});

app.post('/api/auth/register', registerLimiter, async (req, res) => {
  if (!emailTransport) {
    return res.status(503).json({
      error: smtpConfigurationError(),
    });
  }
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 2) return res.status(400).json({ error: 'الاسم قصير جدًا' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
    }
    if (password.length < 10) return res.status(400).json({ error: 'كلمة المرور يجب ألا تقل عن 10 أحرف' });
    const existing = await get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(409).json({ error: 'البريد مسجل بالفعل' });
    const passwordHash = await bcrypt.hash(password, 12);
    const createdAt = now();
    const result = await run(
      "INSERT INTO users(name,email,password_hash,avatar_url,is_online,last_seen,created_at,email_verified,theme,role) VALUES(?,?,?,?,0,?,?,0,'dark',?)",
      [name, email, passwordHash, null, createdAt, createdAt,
        email === FOUNDER_EMAIL ? 'founder' : 'user'],
    );
    let user = await get('SELECT * FROM users WHERE id = ?', [result.id]);
    try {
      await issueEmailVerification(user);
    } catch (error) {
      await run('DELETE FROM users WHERE id=?', [user.id]);
      throw error;
    }
    res.status(201).json({
      verificationRequired: true,
      email: user.email,
      message: 'أرسلنا رمز تأكيد إلى بريدك الإلكتروني',
    });
  } catch (error) {
    const status = error.status || (error.code === 'SQLITE_CONSTRAINT' ? 409 : 500);
    res.status(status).json({
      error: error.status ? error.message : 'تعذر إنشاء الحساب',
    });
  }
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
  }
  if (!user.is_active) return res.status(403).json({ error: 'الحساب موقوف. تواصل مع الإدارة' });
  if (!user.email_verified) {
    return res.status(403).json({ error: 'أكد بريدك الإلكتروني قبل تسجيل الدخول' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

app.get('/api/users/me', authMiddleware, async (req, res) => {
  res.json({ user: publicUser(req.currentUser) });
});

app.patch('/api/users/me', authMiddleware, async (req, res) => {
  const name = req.body.name === undefined ? req.currentUser.name : String(req.body.name).trim();
  const about = req.body.about === undefined ? req.currentUser.about : String(req.body.about).trim();
  const theme = req.body.theme === undefined ? req.currentUser.theme : String(req.body.theme);
  const language = req.body.language === undefined ? req.currentUser.language || 'ar' : String(req.body.language);
  const accentColor = req.body.accentColor === undefined
    ? req.currentUser.accent_color
    : String(req.body.accentColor);
  if (name.length < 2 || name.length > 50) {
    return res.status(400).json({ error: 'الاسم يجب أن يكون بين حرفين و50 حرفًا' });
  }
  if (about.length > 160) return res.status(400).json({ error: 'النبذة لا تتجاوز 160 حرفًا' });
  if (!['light', 'dark'].includes(theme)) {
    return res.status(400).json({ error: 'اختيار المظهر غير صالح' });
  }
  if (!['ar', 'en'].includes(language)) {
    return res.status(400).json({ error: 'اختيار اللغة غير صالح' });
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(accentColor)) {
    return res.status(400).json({ error: 'لون الواجهة غير صالح' });
  }
  await run(
    'UPDATE users SET name=?,about=?,theme=?,language=?,accent_color=? WHERE id=?',
    [name, about, theme, language, accentColor, req.userId],
  );
  const updated = await get('SELECT * FROM users WHERE id=?', [req.userId]);
  res.json({ user: publicUser(updated) });
});

app.post('/api/users/me/profile', authMiddleware, upload.fields([
  { name: 'avatar', maxCount: 1 },
  { name: 'cover', maxCount: 1 },
]), async (req, res) => {
  const name = String(req.body.name ?? req.currentUser.name).trim();
  const about = String(req.body.about ?? req.currentUser.about).trim();
  const location = String(req.body.location ?? req.currentUser.location ?? '').trim();
  const theme = String(req.body.theme ?? req.currentUser.theme);
  const accentColor = String(req.body.accentColor ?? req.currentUser.accent_color);
  const files = req.files || {};
  const avatarFile = files.avatar?.[0];
  const coverFile = files.cover?.[0];
  const temporaryFiles = [avatarFile, coverFile].filter(Boolean).map((file) => file.path);
  const cleanupTemporaryFiles = () => {
    for (const filePath of temporaryFiles) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  };
  if (name.length < 2 || name.length > 50) {
    cleanupTemporaryFiles();
    return res.status(400).json({ error: 'الاسم يجب أن يكون بين حرفين و50 حرفًا' });
  }
  if (about.length > 160 || location.length > 120) {
    cleanupTemporaryFiles();
    return res.status(400).json({ error: 'النبذة أو الموقع يتجاوز الحد المسموح' });
  }
  if (!['light', 'dark'].includes(theme) || !/^#[0-9a-fA-F]{6}$/.test(accentColor)) {
    cleanupTemporaryFiles();
    return res.status(400).json({ error: 'إعدادات المظهر غير صالحة' });
  }

  const createdFiles = [];
  let stage = 'processing';
  let savedToDatabase = false;
  const saveImage = async (file, prefix, width, height, fit) => {
    if (!file) return null;
    if (!file.mimetype.startsWith('image/')) {
      const error = new Error('ارفع صورة PNG أو JPEG أو WebP للغلاف والصورة الشخصية');
      error.status = 400;
      throw error;
    }
    const filename = `${prefix}-${req.userId}-${crypto.randomUUID()}.jpg`;
    const destination = path.join(uploadsDir, filename);
    await sharp(file.path)
      .rotate()
      .resize(width, height, { fit, position: 'attention', withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toFile(destination);
    createdFiles.push(destination);
    return `/uploads/${filename}`;
  };

  try {
    const avatarUrl = await saveImage(avatarFile, 'avatar', 512, 512, 'cover');
    const coverUrl = await saveImage(coverFile, 'cover', 1600, 640, 'cover');
    stage = 'saving';
    await run(
      `UPDATE users SET name=?,about=?,location=?,theme=?,accent_color=?,
       avatar_url=?,cover_url=? WHERE id=?`,
      [
        name, about, location, theme, accentColor,
        avatarUrl || req.currentUser.avatar_url || null,
        coverUrl || req.currentUser.cover_url || null,
        req.userId,
      ],
    );
    savedToDatabase = true;
    const updated = await get('SELECT * FROM users WHERE id=?', [req.userId]);
    res.json({ user: publicUser(updated) });
  } catch (error) {
    if (!savedToDatabase) {
      for (const filePath of createdFiles) {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    }
    if (!error.status) error.status = stage === 'processing' ? 400 : 500;
    throw error;
  } finally {
    cleanupTemporaryFiles();
  }
});

app.post('/api/users/me/avatar', authMiddleware, upload.single('file'), async (req, res) => {
  if (!req.file || !req.file.mimetype.startsWith('image/')) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'ارفع صورة PNG أو JPEG أو WebP' });
  }
  const filename = `avatar-${req.userId}-${crypto.randomUUID()}.jpg`;
  const destination = path.join(uploadsDir, filename);
  try {
    await sharp(req.file.path)
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toFile(destination);
    fs.unlink(req.file.path, () => {});
    await run('UPDATE users SET avatar_url=? WHERE id=?', [`/uploads/${filename}`, req.userId]);
    const updated = await get('SELECT * FROM users WHERE id=?', [req.userId]);
    res.json({ user: publicUser(updated) });
  } catch (error) {
    fs.unlink(destination, () => {});
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: 'تعذر معالجة الصورة' });
  }
});

app.patch('/api/users/me/password', authMiddleware, async (req, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  if (!(await bcrypt.compare(currentPassword, req.currentUser.password_hash))) {
    return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  }
  if (newPassword.length < 10) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف' });
  }
  await run('UPDATE users SET password_hash=? WHERE id=?', [
    await bcrypt.hash(newPassword, 12),
    req.userId,
  ]);
  res.json({ ok: true });
});

app.patch('/api/users/me/status', authMiddleware, async (req, res) => {
  const isOnline = req.body.isOnline === true;
  await run(
    'UPDATE users SET is_online = ?, last_seen = ? WHERE id = ?',
    [isOnline ? 1 : 0, now(), req.userId],
  );
  const user = await get('SELECT * FROM users WHERE id = ?', [req.userId]);
  res.json({ user: publicUser(user) });
});

app.get('/api/users', authMiddleware, async (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const users = await all(
    'SELECT * FROM users WHERE id != ? AND (name LIKE ? OR email LIKE ?) ORDER BY name',
    [req.userId, search, search],
  );
  res.json({ users: users.map(publicUser) });
});

app.get('/api/admin/overview', authMiddleware, adminMiddleware, async (_req, res) => {
  const users = await get('SELECT COUNT(*) AS count FROM users');
  const verified = await get('SELECT COUNT(*) AS count FROM users WHERE email_verified=1');
  const active = await get('SELECT COUNT(*) AS count FROM users WHERE is_active=1');
  const chats = await get('SELECT COUNT(*) AS count FROM chats');
  const messages = await get('SELECT COUNT(*) AS count FROM messages');
  res.json({
    users: users.count,
    verifiedUsers: verified.count,
    activeUsers: active.count,
    chats: chats.count,
    messages: messages.count,
  });
});

app.get('/api/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const users = await all(
    `SELECT id,name,email,about,role,role_frozen,email_verified,is_active,suspended_until,avatar_url,theme,accent_color,created_at,last_seen
     FROM users WHERE name LIKE ? OR email LIKE ? ORDER BY id DESC LIMIT 200`,
    [search, search],
  );
  res.json({ users: users.map((user) => ({
    ...publicUser(user),
    isActive: activeStatus(user),
    createdAt: user.created_at,
    suspendedUntil: user.suspended_until,
  })) });
});

app.patch('/api/admin/users/:userId', authMiddleware, adminMiddleware, async (req, res) => {
  const targetId = Number(req.params.userId);
  const target = await get('SELECT * FROM users WHERE id=?', [targetId]);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (!canManageTarget(req.currentUser, target) ||
      target.email.toLowerCase() === FOUNDER_EMAIL) {
    return res.status(403).json({ error: 'لا يمكنك إدارة حساب برتبة مساوية أو أعلى منك' });
  }
  const changes = Object.keys(req.body);
  if (!changes.length || changes.some((key) =>
    !['role', 'isActive', 'roleFrozen', 'suspendHours'].includes(key)) ||
      (req.body.suspendHours !== undefined && req.body.isActive !== false)) {
    return res.status(400).json({ error: 'بيانات التعديل غير صالحة' });
  }
  let role = target.role;
  if (req.body.role !== undefined) {
    role = String(req.body.role);
    if (!canAssignRole(req.currentUser, target, role)) {
      return res.status(403).json({ error: 'لا تملك صلاحية تعيين هذه الرتبة أو خفضها' });
    }
  }
  let isActive = Boolean(target.is_active);
  let suspendedUntil = target.suspended_until;
  if (req.body.isActive !== undefined) {
    if (typeof req.body.isActive !== 'boolean') {
      return res.status(400).json({ error: 'حالة الحساب غير صالحة' });
    }
    const actorLevel = roleLevel(req.currentUser.role);
    if (actorLevel < 3) {
      return res.status(403).json({ error: 'رتبتك لا تسمح بإيقاف الحسابات' });
    }
    isActive = req.body.isActive;
    if (isActive) {
      suspendedUntil = null;
    } else {
      const maxHours = actorLevel === 3 ? 24 : actorLevel === 4 ? 168 : null;
      const requestedHours = req.body.suspendHours === undefined
        ? maxHours
        : Number(req.body.suspendHours);
      if (requestedHours !== null &&
          (!Number.isFinite(requestedHours) || requestedHours <= 0 || requestedHours > maxHours)) {
        return res.status(400).json({ error: `مدة الإيقاف يجب ألا تتجاوز ${maxHours} ساعة` });
      }
      suspendedUntil = requestedHours === null
        ? null
        : new Date(Date.now() + requestedHours * 60 * 60 * 1000).toISOString();
    }
  }
  let roleFrozen = Boolean(target.role_frozen);
  if (req.body.roleFrozen !== undefined) {
    if (typeof req.body.roleFrozen !== 'boolean' || roleLevel(req.currentUser.role) < 4) {
      return res.status(403).json({ error: 'لا تملك صلاحية تجميد الرتب' });
    }
    roleFrozen = req.body.roleFrozen;
  }
  await run(
    'UPDATE users SET role=?,is_active=?,suspended_until=?,role_frozen=? WHERE id=?',
    [role, isActive ? 1 : 0, suspendedUntil, roleFrozen ? 1 : 0, targetId],
  );
  const action = changes.map((key) => `${key}:${String(req.body[key])}`).join(', ');
  await writeAdminLog(req.currentUser, 'user_updated', target, action);
  if (!isActive || role !== target.role || roleFrozen !== Boolean(target.role_frozen)) {
    connectedUserDisconnect(targetId);
  }
  const updated = await get('SELECT * FROM users WHERE id=?', [targetId]);
  res.json({ user: {
    ...publicUser(updated),
    isActive: activeStatus(updated),
    suspendedUntil: updated.suspended_until,
  } });
});

app.delete('/api/admin/users/:userId/permanent', authMiddleware, requireRank(5), async (req, res) => {
  const target = await get('SELECT * FROM users WHERE id=?', [Number(req.params.userId)]);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (!canManageTarget(req.currentUser, target) || target.email.toLowerCase() === FOUNDER_EMAIL) {
    return res.status(403).json({ error: 'لا يمكنك حذف حساب برتبة مساوية أو أعلى منك' });
  }
  if (String(req.body.confirmEmail || '').trim().toLowerCase() !== target.email.toLowerCase()) {
    return res.status(400).json({ error: 'أدخل البريد الإلكتروني للحساب لتأكيد الحذف النهائي' });
  }
  await permanentlyDeleteUser(req.currentUser, target);
  res.json({ ok: true });
});

app.post('/api/admin/users/:userId/verification-reminder', authMiddleware, requireRank(5), otpRequestLimiter, async (req, res) => {
  const target = await get('SELECT * FROM users WHERE id=?', [Number(req.params.userId)]);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (!canManageTarget(req.currentUser, target) ||
      target.email.toLowerCase() === FOUNDER_EMAIL) {
    return res.status(403).json({ error: 'لا يمكنك إدارة حساب برتبة مساوية أو أعلى منك' });
  }
  if (target.email_verified) {
    return res.status(409).json({ error: 'البريد الإلكتروني مؤكد بالفعل' });
  }
  try {
    await issueEmailVerification(target);
    await writeAdminLog(req.currentUser, 'verification_reminder_sent', target, 'email remains unable to log in until verified');
    res.json({ ok: true, message: 'تم إرسال رمز التحقق. الحساب غير المؤكد لا يستطيع تسجيل الدخول.' });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رسالة التحقق' });
  }
});

app.get('/api/admin/reports', authMiddleware, requireRank(2), async (_req, res) => {
  const reports = await all(
    `SELECT r.*, reporter.name AS reporter_name, target.name AS target_name,
      reviewer.name AS reviewer_name
     FROM user_reports r
     JOIN users reporter ON reporter.id=r.reporter_id
     JOIN users target ON target.id=r.target_user_id
     LEFT JOIN users reviewer ON reviewer.id=r.reviewed_by
     ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.id DESC LIMIT 200`,
  );
  res.json({ reports });
});

app.get('/api/admin/moderators', authMiddleware, requireRank(2), async (_req, res) => {
  const moderators = await all(
    `SELECT u.id,u.name,u.email,u.role,u.role_frozen,u.is_active,
      (SELECT COUNT(*) FROM user_reports r WHERE r.target_user_id=u.id) AS report_count,
      (SELECT COUNT(*) FROM user_warnings w WHERE w.target_user_id=u.id) AS warning_count
     FROM users u WHERE u.role IN ('moderator','senior_moderator','supervisor','head_of_moderation')
     ORDER BY CASE u.role WHEN 'head_of_moderation' THEN 0 WHEN 'supervisor' THEN 1
       WHEN 'senior_moderator' THEN 2 ELSE 3 END,u.id`,
  );
  res.json({ moderators });
});

app.patch('/api/admin/reports/:reportId', authMiddleware, requireRank(2), async (req, res) => {
  const status = String(req.body.status || '');
  if (!['reviewed', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'حالة البلاغ غير صالحة' });
  }
  const report = await get('SELECT * FROM user_reports WHERE id=?', [Number(req.params.reportId)]);
  if (!report) return res.status(404).json({ error: 'البلاغ غير موجود' });
  await run('UPDATE user_reports SET status=?,reviewed_by=? WHERE id=?', [
    status, req.userId, report.id,
  ]);
  await writeAdminLog(req.currentUser, 'report_reviewed', null, `report=${report.id}; status=${status}`);
  res.json({ ok: true });
});

app.post('/api/reports', authMiddleware, async (req, res) => {
  const targetId = Number(req.body.targetUserId);
  const messageId = req.body.messageId ? Number(req.body.messageId) : null;
  const chatId = req.body.chatId ? Number(req.body.chatId) : null;
  const reason = String(req.body.reason || '').trim();
  if (!targetId || targetId === req.userId || reason.length < 5 || reason.length > 1000) {
    return res.status(400).json({ error: 'بيانات البلاغ غير مكتملة أو غير صالحة' });
  }
  const target = await get('SELECT id FROM users WHERE id=?', [targetId]);
  if (!target) return res.status(404).json({ error: 'العضو غير موجود' });
  if (messageId) {
    const message = await get(
      'SELECT id,chat_id,sender_id FROM messages WHERE id=?',
      [messageId],
    );
    if (!message || message.sender_id !== targetId ||
        (chatId && Number(message.chat_id) !== chatId)) {
      return res.status(400).json({ error: 'الرسالة لا تطابق العضو المبلّغ عنه' });
    }
    const membership = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [message.chat_id, req.userId],
    );
    if (!membership && (roleLevel(req.currentUser.role) < 1 || req.currentUser.role_frozen)) {
      return res.status(403).json({ error: 'لا يمكنك الإبلاغ عن هذه الرسالة' });
    }
  }
  const result = await run(
    'INSERT INTO user_reports(reporter_id,target_user_id,chat_id,message_id,reason,created_at) VALUES(?,?,?,?,?,?)',
    [req.userId, targetId, chatId, messageId, reason, now()],
  );
  res.status(201).json({ reportId: result.id, status: 'open' });
});

app.post('/api/admin/users/:userId/warnings', authMiddleware, requireRank(2), async (req, res) => {
  const target = await get('SELECT * FROM users WHERE id=?', [Number(req.params.userId)]);
  const reason = String(req.body.reason || '').trim();
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (!canManageTarget(req.currentUser, target) || target.email.toLowerCase() === FOUNDER_EMAIL) {
    return res.status(403).json({ error: 'لا يمكنك توجيه إنذار لرتبة مساوية أو أعلى منك' });
  }
  if (roleLevel(req.currentUser.role) === 2 && roleLevel(target.role) !== 1) {
    return res.status(403).json({ error: 'كبير المراقبين يوجه الإنذارات للمراقبين فقط' });
  }
  if (reason.length < 5 || reason.length > 1000) {
    return res.status(400).json({ error: 'سبب الإنذار يجب أن يكون بين 5 و1000 حرف' });
  }
  const result = await run(
    'INSERT INTO user_warnings(issued_by,target_user_id,reason,created_at) VALUES(?,?,?,?)',
    [req.userId, target.id, reason, now()],
  );
  await writeAdminLog(req.currentUser, 'user_warned', target, `warning=${result.id}; ${reason}`);
  res.status(201).json({ warningId: result.id });
});

app.get('/api/admin/logs', authMiddleware, requireRank(8), async (_req, res) => {
  const logs = await all(
    `SELECT id,actor_user_id,actor_email,action,target_user_id,target_email,details,created_at
     FROM admin_logs ORDER BY id DESC LIMIT 500`,
  );
  res.json({ logs });
});

app.get('/api/platform/settings', authMiddleware, async (_req, res) => {
  const settings = await all('SELECT key,value FROM platform_settings');
  res.json({ settings: Object.fromEntries(settings.map(({ key, value }) => [key, value])) });
});

app.get('/api/admin/settings', authMiddleware, requireRank(8), async (_req, res) => {
  const settings = await all('SELECT key,value,updated_at FROM platform_settings ORDER BY key');
  res.json({ settings: Object.fromEntries(settings.map(({ key, value, updated_at }) =>
    [key, { value, updatedAt: updated_at }])) });
});

app.patch('/api/admin/settings', authMiddleware, requireRank(8), async (req, res) => {
  const banner = String(req.body.announcementBanner || '').trim();
  if (banner.length > 300) {
    return res.status(400).json({ error: 'إعلان المنصة لا يتجاوز 300 حرف' });
  }
  await run(
    `INSERT INTO platform_settings(key,value,updated_by,updated_at) VALUES('announcement_banner',?,?,?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
    [banner, req.userId, now()],
  );
  await writeAdminLog(req.currentUser, 'platform_settings_updated', null, 'announcement_banner');
  res.json({ announcementBanner: banner });
});

app.get('/api/announcements', authMiddleware, async (_req, res) => {
  res.json({ announcements: await all(
    `SELECT a.id,a.created_by,a.title,a.body,a.created_at,u.name AS author_name,u.role AS author_role
     FROM announcements a JOIN users u ON u.id=a.created_by
     ORDER BY a.id DESC LIMIT 100`,
  ) });
});

app.post('/api/announcements', authMiddleware, requireRank(5), async (req, res) => {
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  if (title.length < 2 || title.length > 100 || body.length < 2 || body.length > 3000) {
    return res.status(400).json({ error: 'عنوان الإعلان ومحتواه غير صالحين' });
  }
  const result = await run(
    'INSERT INTO announcements(created_by,title,body,created_at) VALUES(?,?,?,?)',
    [req.userId, title, body, now()],
  );
  await writeAdminLog(req.currentUser, 'announcement_created', null, `announcement=${result.id}`);
  res.status(201).json({ id: result.id, title, body });
});

app.delete('/api/announcements/:announcementId', authMiddleware, requireRank(5), async (req, res) => {
  const announcement = await get(
    'SELECT a.*,u.role AS author_role,u.id AS author_id FROM announcements a JOIN users u ON u.id=a.created_by WHERE a.id=?',
    [Number(req.params.announcementId)],
  );
  if (!announcement) return res.status(404).json({ error: 'الإعلان غير موجود' });
  const author = { id: announcement.author_id, role: announcement.author_role };
  if (req.currentUser.id !== author.id && !canManageTarget(req.currentUser, author)) {
    return res.status(403).json({ error: 'لا يمكنك حذف إعلان رتبة مساوية أو أعلى منك' });
  }
  await run('DELETE FROM announcements WHERE id=?', [announcement.id]);
  await writeAdminLog(req.currentUser, 'announcement_deleted', null, `announcement=${announcement.id}`);
  res.json({ ok: true });
});

app.get('/api/community/events', authMiddleware, async (_req, res) => {
  res.json({ events: await all(
    `SELECT e.id,e.created_by,e.title,e.description,e.starts_at,e.created_at,u.name AS author_name,u.role AS author_role
     FROM community_events e JOIN users u ON u.id=e.created_by
     ORDER BY COALESCE(e.starts_at,e.created_at) DESC LIMIT 100`,
  ) });
});

app.post('/api/community/events', authMiddleware, requireRank(6), async (req, res) => {
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();
  const startsAt = req.body.startsAt ? new Date(req.body.startsAt) : null;
  if (title.length < 2 || title.length > 100 || description.length > 3000 ||
      (startsAt && Number.isNaN(startsAt.getTime()))) {
    return res.status(400).json({ error: 'بيانات الفعالية غير صالحة' });
  }
  const result = await run(
    'INSERT INTO community_events(created_by,title,description,starts_at,created_at) VALUES(?,?,?,?,?)',
    [req.userId, title, description, startsAt?.toISOString() || null, now()],
  );
  await writeAdminLog(req.currentUser, 'community_event_created', null, `event=${result.id}`);
  res.status(201).json({ id: result.id, title, description, startsAt: startsAt?.toISOString() || null });
});

app.delete('/api/community/events/:eventId', authMiddleware, requireRank(6), async (req, res) => {
  const event = await get(
    'SELECT e.*,u.role AS author_role,u.id AS author_id FROM community_events e JOIN users u ON u.id=e.created_by WHERE e.id=?',
    [Number(req.params.eventId)],
  );
  if (!event) return res.status(404).json({ error: 'الفعالية غير موجودة' });
  if (req.currentUser.id !== event.author_id &&
      !canManageTarget(req.currentUser, { id: event.author_id, role: event.author_role })) {
    return res.status(403).json({ error: 'لا يمكنك حذف فعالية رتبة مساوية أو أعلى منك' });
  }
  await run('DELETE FROM community_events WHERE id=?', [event.id]);
  await writeAdminLog(req.currentUser, 'community_event_deleted', null, `event=${event.id}`);
  res.json({ ok: true });
});

app.delete('/api/admin/messages/:messageId', authMiddleware, requireRank(3), async (req, res) => {
  const message = await get(
    `SELECT m.*,u.id AS sender_user_id,u.role AS sender_role,u.email AS sender_email
     FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
    [Number(req.params.messageId)],
  );
  if (!message) return res.status(404).json({ error: 'الرسالة غير موجودة' });
  const sender = { id: message.sender_user_id, role: message.sender_role, email: message.sender_email };
  if (!canManageTarget(req.currentUser, sender) || sender.email.toLowerCase() === FOUNDER_EMAIL) {
    return res.status(403).json({ error: 'لا يجوز حذف رسالة شخص برتبة مساوية أو أعلى منك' });
  }
  if (message.file_url?.startsWith('/uploads/')) {
    const fileName = path.basename(message.file_url);
    const filePath = path.join(uploadsDir, fileName);
    if (path.dirname(filePath) === uploadsDir && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const thumbPath = `${filePath}.thumb.jpg`;
    if (path.dirname(thumbPath) === uploadsDir && fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
  }
  await run(
    "UPDATE messages SET text='تم حذف هذه الرسالة',file_url=NULL,file_name=NULL,file_type=NULL,is_deleted=1 WHERE id=?",
    [message.id],
  );
  await writeAdminLog(req.currentUser, 'message_deleted', sender, `message=${message.id}; chat=${message.chat_id}`);
  io.to(`chat:${message.chat_id}`).emit('message_removed', { messageId: message.id });
  res.json({ ok: true });
});

app.post('/api/chats/direct', authMiddleware, async (req, res) => {
  const recipientId = Number(req.body.userId);
  if (!Number.isSafeInteger(recipientId) || recipientId <= 0 || recipientId === req.userId) {
    return res.status(400).json({ error: 'اختر مستخدمًا آخر لبدء المحادثة' });
  }
  const recipient = await get('SELECT id FROM users WHERE id = ?', [recipientId]);
  if (!recipient) return res.status(404).json({ error: 'المستخدم غير موجود' });

  const memberIds = [req.userId, recipientId].sort((left, right) => left - right);
  const directKey = `${memberIds[0]}:${memberIds[1]}`;
  let chat = await get(
    "SELECT * FROM chats WHERE type='direct' AND direct_key=?",
    [directKey],
  );
  if (chat) {
    const joinedAt = now();
    await run(
      `INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at)
       VALUES(?,?, 'member', ?),(?,?, 'member', ?)`,
      [chat.id, req.userId, joinedAt, chat.id, recipientId, joinedAt],
    );
    return res.json({ chat });
  }
  const createdAt = now();
  try {
    const result = await run(
      'INSERT INTO chats(type,name,created_by,created_at,direct_key) VALUES(?,?,?,?,?)',
      ['direct', null, req.userId, createdAt, directKey],
    );
    await run(
      'INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?),(?,?,?,?)',
      [result.id, req.userId, 'member', createdAt, result.id, recipientId, 'member', createdAt],
    );
    chat = await get('SELECT * FROM chats WHERE id=?', [result.id]);
    return res.status(201).json({ chat });
  } catch (error) {
    if (!error.message?.includes('UNIQUE constraint failed: chats.direct_key')) throw error;
    chat = await get("SELECT * FROM chats WHERE type='direct' AND direct_key=?", [directKey]);
    if (!chat) throw error;
    await run(
      `INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at)
       VALUES(?,?, 'member', ?),(?,?, 'member', ?)`,
      [chat.id, req.userId, createdAt, chat.id, recipientId, createdAt],
    );
    return res.json({ chat });
  }
});

app.post('/api/chats/group', authMiddleware, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const memberIds = [...new Set([req.userId, ...(req.body.memberIds || []).map(Number).filter(Boolean)])];
  if (name.length < 2) return res.status(400).json({ error: 'اسم المجموعة مطلوب' });
  const createdAt = now();
  const result = await run(
    'INSERT INTO chats(type,name,created_by,created_at) VALUES(?,?,?,?)',
    ['group', name, req.userId, createdAt],
  );
  for (const memberId of memberIds) {
    await run(
      'INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?)',
      [result.id, memberId, memberId === req.userId ? 'admin' : 'member', createdAt],
    );
  }
  res.status(201).json({ chat: await get('SELECT * FROM chats WHERE id = ?', [result.id]) });
});

app.get('/api/chats/:chatId/info', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const membership = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [chatId, req.userId],
  );
  if (!membership && (roleLevel(req.currentUser.role) < 1 || req.currentUser.role_frozen)) {
    return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  }
  const chat = await get('SELECT * FROM chats WHERE id=?', [chatId]);
  if (!chat) return res.status(404).json({ error: 'المحادثة غير موجودة' });
  const members = await all(
    `SELECT u.id,u.name,u.avatar_url,u.cover_url,u.about,u.location,u.email_verified,
       u.role,u.is_online,u.last_seen
     FROM chat_members cm JOIN users u ON u.id=cm.user_id
     WHERE cm.chat_id=? ORDER BY cm.joined_at`,
    [chatId],
  );
  res.json({ chat, members: members.map((member) => ({
    id: member.id,
    name: member.name,
    avatarUrl: member.avatar_url,
    coverUrl: member.cover_url,
    about: member.about || '',
    location: member.location || '',
    emailVerified: Boolean(member.email_verified),
    role: member.role,
    isOnline: Boolean(member.is_online),
    lastSeen: member.last_seen,
  })) });
});

app.post('/api/chats/:chatId/favorite', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
  if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  const current = await get('SELECT favorite FROM chat_preferences WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
  const favorite = req.body.favorite === undefined ? !Boolean(current?.favorite) : req.body.favorite === true;
  await run(
    `INSERT INTO chat_preferences(user_id,chat_id,favorite) VALUES(?,?,?)
     ON CONFLICT(user_id,chat_id) DO UPDATE SET favorite=excluded.favorite`,
    [req.userId, chatId, favorite ? 1 : 0],
  );
  res.json({ favorite });
});

app.post('/api/chats/:chatId/theme', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
  if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  const theme = String(req.body.theme || '');
  if (!['dark', 'teal', 'charcoal'].includes(theme)) {
    return res.status(400).json({ error: 'سمة المحادثة غير صالحة' });
  }
  await run(
    `INSERT INTO chat_preferences(user_id,chat_id,theme) VALUES(?,?,?)
     ON CONFLICT(user_id,chat_id) DO UPDATE SET theme=excluded.theme`,
    [req.userId, chatId, theme],
  );
  res.json({ theme });
});

app.delete('/api/chats/:chatId/messages', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
  if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  const clearedBefore = now();
  await run(
    `INSERT INTO chat_preferences(user_id,chat_id,cleared_before) VALUES(?,?,?)
     ON CONFLICT(user_id,chat_id) DO UPDATE SET cleared_before=excluded.cleared_before`,
    [req.userId, chatId, clearedBefore],
  );
  res.json({ ok: true, clearedBefore });
});

app.delete('/api/chats/:chatId', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const result = await run(
    'DELETE FROM chat_members WHERE chat_id=? AND user_id=?',
    [chatId, req.userId],
  );
  if (!result.changes) return res.status(404).json({ error: 'المحادثة غير موجودة في قائمتك' });
  res.json({ ok: true });
});

app.get('/api/chats', authMiddleware, async (req, res) => {
  const chats = await all(
    `SELECT DISTINCT c.*,
      (SELECT COALESCE(
          NULLIF(m.text,''),
          CASE
            WHEN m.file_type LIKE 'audio/%' THEN 'رسالة صوتية'
            WHEN m.file_type LIKE 'image/%' THEN 'صورة'
            WHEN m.file_type LIKE 'video/%' THEN 'فيديو'
            ELSE NULLIF(m.file_name,'')
          END,
          'مرفق'
        ) FROM messages m WHERE m.chat_id=c.id
        AND (pref.cleared_before IS NULL OR m.created_at>pref.cleared_before)
        ORDER BY m.id DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM messages m WHERE m.chat_id=c.id
        AND (pref.cleared_before IS NULL OR m.created_at>pref.cleared_before)
        ORDER BY m.id DESC LIMIT 1) AS last_message_time,
      (SELECT COUNT(*) FROM chat_members cm WHERE cm.chat_id=c.id) AS member_count,
      (SELECT COUNT(*) FROM messages unread WHERE unread.chat_id=c.id
        AND unread.sender_id!=? AND unread.status!='seen'
        AND (pref.cleared_before IS NULL OR unread.created_at>pref.cleared_before)) AS unread_count,
      peer.id AS peer_id,
      peer.name AS peer_name,
      peer.avatar_url AS peer_avatar,
      peer.is_online AS peer_is_online,
      peer.last_seen AS peer_last_seen,
      COALESCE(pref.favorite,0) AS is_favorite,
      COALESCE(pref.theme,'dark') AS chat_theme,
      pref.cleared_before
     FROM chats c
     LEFT JOIN chat_members mine ON mine.chat_id=c.id AND mine.user_id=?
     LEFT JOIN chat_members peer_member ON peer_member.chat_id=c.id
       AND c.type='direct' AND peer_member.user_id!=?
       AND (SELECT COUNT(*) FROM chat_members participant WHERE participant.chat_id=c.id)=2
     LEFT JOIN users peer ON peer.id=peer_member.user_id
     LEFT JOIN chat_preferences pref ON pref.chat_id=c.id AND pref.user_id=?
     WHERE mine.user_id=?
     ORDER BY COALESCE(last_message_time,c.created_at) DESC`,
    [req.userId, req.userId, req.userId, req.userId, req.userId],
  );
  res.json({ chats });
});

app.get('/api/chats/:chatId/messages', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const member = await get(
    'SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?',
    [chatId, req.userId],
  );
  if (!member && (roleLevel(req.currentUser.role) < 1 || req.currentUser.role_frozen)) {
    return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  }
  const preference = member
    ? await get('SELECT cleared_before FROM chat_preferences WHERE chat_id=? AND user_id=?', [chatId, req.userId])
    : null;
  const messages = await all(
    `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role
     FROM messages m JOIN users u ON u.id=m.sender_id
     WHERE m.chat_id=? AND (? IS NULL OR m.created_at>?) ORDER BY m.id ASC`,
    [chatId, preference?.cleared_before || null, preference?.cleared_before || null],
  );
  const reactions = await all(
    `SELECT r.message_id,r.user_id,r.emoji FROM message_reactions r
     JOIN messages m ON m.id=r.message_id WHERE m.chat_id=?`,
    [chatId],
  );
  const flags = member ? await all(
    `SELECT f.message_id,f.flag FROM user_message_flags f
     JOIN messages m ON m.id=f.message_id WHERE m.chat_id=? AND f.user_id=?`,
    [chatId, req.userId],
  ) : [];
  const reactionsByMessage = new Map();
  for (const reaction of reactions) {
    const list = reactionsByMessage.get(reaction.message_id) || [];
    list.push({ userId: reaction.user_id, emoji: reaction.emoji });
    reactionsByMessage.set(reaction.message_id, list);
  }
  const flagsByMessage = new Map();
  for (const flag of flags) {
    const values = flagsByMessage.get(flag.message_id) || [];
    values.push(flag.flag);
    flagsByMessage.set(flag.message_id, values);
  }
  res.json({ messages: messages.map((message) => ({
    ...message,
    reactions: reactionsByMessage.get(message.id) || [],
    pinned: flagsByMessage.get(message.id)?.includes('pin') || false,
    starred: flagsByMessage.get(message.id)?.includes('star') || false,
  })) });
});

app.post('/api/messages/:messageId/reactions', authMiddleware, async (req, res) => {
  const emoji = String(req.body.emoji || '');
  try {
    const result = await toggleMessageReaction(Number(req.params.messageId), req.userId, emoji);
    res.json(result);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'تعذر تحديث التفاعل' });
  }
});

app.post('/api/messages/:messageId/flags', authMiddleware, async (req, res) => {
  const messageId = Number(req.params.messageId);
  const flag = String(req.body.flag || '');
  if (!['pin', 'star'].includes(flag)) {
    return res.status(400).json({ error: 'نوع التمييز غير صالح' });
  }
  const message = await get('SELECT id,chat_id,is_deleted FROM messages WHERE id=?', [messageId]);
  if (!message || message.is_deleted) return res.status(404).json({ error: 'الرسالة غير موجودة' });
  const member = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [message.chat_id, req.userId],
  );
  if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه الرسالة' });
  const existing = await get(
    'SELECT 1 FROM user_message_flags WHERE user_id=? AND message_id=? AND flag=?',
    [req.userId, messageId, flag],
  );
  const active = !existing;
  if (active) {
    await run(
      'INSERT INTO user_message_flags(user_id,message_id,flag,created_at) VALUES(?,?,?,?)',
      [req.userId, messageId, flag, now()],
    );
  } else {
    await run(
      'DELETE FROM user_message_flags WHERE user_id=? AND message_id=? AND flag=?',
      [req.userId, messageId, flag],
    );
  }
  io.to(`chat:${message.chat_id}`).emit('message_flag', {
    messageId, userId: req.userId, flag, active,
  });
  res.json({ flag, active });
});

app.post('/api/messages/:messageId/forward', authMiddleware, async (req, res) => {
  const sourceId = Number(req.params.messageId);
  const chatId = Number(req.body.chatId);
  const source = await get('SELECT * FROM messages WHERE id=? AND is_deleted=0', [sourceId]);
  if (!source) return res.status(404).json({ error: 'الرسالة غير موجودة' });
  const sourceMember = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [source.chat_id, req.userId],
  );
  const targetMember = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [chatId, req.userId],
  );
  if (!sourceMember || !targetMember) {
    return res.status(403).json({ error: 'يجب أن تكون عضوًا في المحادثتين لإعادة التوجيه' });
  }
  if (!source.text && !source.file_url) {
    return res.status(400).json({ error: 'لا يمكن إعادة توجيه هذه الرسالة' });
  }
  const result = await run(
    `INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at)
     VALUES(?,?,?,?,?, ?,NULL,'sent',?)`,
    [chatId, req.userId, source.text, source.file_url, source.file_name, source.file_type, now()],
  );
  const message = await get(
    `SELECT m.*,u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role
     FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
    [result.id],
  );
  await broadcastNewMessage(chatId, message);
  res.status(201).json({ message });
});

app.post('/api/chats/:chatId/messages', authMiddleware, async (req, res) => {
  const chatId = Number(req.params.chatId);
  const member = await get(
    'SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?',
    [chatId, req.userId],
  );
  if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  const text = String(req.body.text || '').trim();
  const replyTo = req.body.replyTo ? Number(req.body.replyTo) : null;
  if (!text) return res.status(400).json({ error: 'نص الرسالة مطلوب' });
  const result = await run(
    'INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
    [chatId, req.userId, text, null, null, null, replyTo, 'sent', now()],
  );
  const message = await get(
    `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role FROM messages m
     JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
    [result.id],
  );
  await broadcastNewMessage(chatId, message);
  res.status(201).json({ message });
});

app.post('/api/chats/:chatId/upload', authMiddleware, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'الملف مطلوب' });
  const chatId = Number(req.params.chatId);
  const member = await get(
    'SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?',
    [chatId, req.userId],
  );
  if (!member) {
    fs.unlink(req.file.path, () => {});
    return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
  }
  if (req.file.mimetype.startsWith('image/')) {
    const optimizedPath = path.join(uploadsDir, `${crypto.randomUUID()}.jpg`);
    await sharp(req.file.path)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toFile(optimizedPath);
    await sharp(req.file.path)
      .rotate()
      .resize({ width: 320, height: 320, fit: 'cover' })
      .jpeg({ quality: 68 })
      .toFile(`${req.file.path}.thumb.jpg`);
    fs.unlinkSync(req.file.path);
    req.file.path = optimizedPath;
    req.file.mimetype = 'image/jpeg';
  }
  const fileUrl = `/uploads/${path.basename(req.file.path)}`;
  const text = String(req.body.text || '').trim() || null;
  const replyTo = req.body.replyTo ? Number(req.body.replyTo) : null;
  const result = await run(
    'INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
    [chatId, req.userId, text, fileUrl, req.file.originalname, req.file.mimetype, replyTo, 'sent', now()],
  );
  const message = await get(
    `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role FROM messages m
     JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
    [result.id],
  );
  await broadcastNewMessage(chatId, message);
  res.status(201).json({ message });
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE'
      ? 'حجم الملف أكبر من 10 ميجابايت'
      : 'تعذر رفع الملف' });
  }
  res.status(error.status || 400).json({ error: error.message || 'حدث خطأ' });
});

const io = new Server(server, {
  cors: {
    origin: corsOrigins,
    credentials: true,
  },
});

async function broadcastNewMessage(chatId, message) {
  const conversationId = Number(chatId);
  const recipients = await all(
    'SELECT user_id FROM chat_members WHERE chat_id=? AND user_id!=?',
    [conversationId, Number(message.sender_id)],
  );
  io.to(`chat:${conversationId}`).emit('new_message', message);
  const summary = {
    conversation_id: conversationId,
    last_message: message.text || message.file_name ||
      (message.file_type?.startsWith('audio/') ? 'رسالة صوتية' : 'مرفق'),
    last_message_time: message.created_at,
    sender_id: Number(message.sender_id),
  };
  for (const recipient of recipients) {
    io.to(String(recipient.user_id)).emit('conversation_updated', summary);
  }
}

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('التوكن مطلوب'));
    socket.auth = jwt.verify(token, jwtSecret);
    socket.userId = Number(socket.auth.sub);
    const user = await get('SELECT is_active,suspended_until FROM users WHERE id=?', [socket.userId]);
    if (user?.suspended_until && new Date(user.suspended_until).getTime() <= Date.now()) {
      await run('UPDATE users SET is_active=1,suspended_until=NULL WHERE id=?', [socket.userId]);
      user.is_active = 1;
    }
    if (!user || !user.is_active) return next(new Error('الحساب غير متاح'));
    next();
  } catch (_error) {
    next(new Error('التوكن غير صالح'));
  }
});

io.on('connection', async (socket) => {
  socket.join(String(socket.userId));
  await run(
    'UPDATE users SET is_online=1,last_seen=? WHERE id=?',
    [now(), socket.userId],
  );
  io.emit('online_status', { userId: socket.userId, isOnline: true });

  const joinConversation = async (payload) => {
    const rawConversationId = payload && typeof payload === 'object'
      ? payload.conversationId ?? payload.chatId
      : payload;
    const chatId = Number(rawConversationId);
    if (!Number.isSafeInteger(chatId) || chatId <= 0) return;
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [chatId, socket.userId],
    );
    const user = await get('SELECT role,role_frozen FROM users WHERE id=?', [socket.userId]);
    if (!member && (!user || user.role_frozen || roleLevel(user.role) < 1)) return;
    socket.join(`chat:${chatId}`);
  };
  socket.on('join_conversation', joinConversation);
  socket.on('join_room', joinConversation);

  socket.on('send_message', async ({ chatId, text, replyTo }) => {
    const cleanText = String(text || '').trim();
    if (!cleanText) return;
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [Number(chatId), socket.userId],
    );
    if (!member) return;
    const result = await run(
      'INSERT INTO messages(chat_id,sender_id,text,reply_to,status,created_at) VALUES(?,?,?,?,?,?)',
      [Number(chatId), socket.userId, cleanText, replyTo ? Number(replyTo) : null, 'sent', now()],
    );
    const message = await get(
      `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role FROM messages m
       JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
      [result.id],
    );
    await broadcastNewMessage(chatId, message);
  });

  socket.on('typing', async ({ chatId, isTyping }) => {
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [Number(chatId), socket.userId],
    );
    if (!member) return;
    socket.to(`chat:${Number(chatId)}`).emit('typing', {
      chatId: Number(chatId),
      userId: socket.userId,
      isTyping: Boolean(isTyping),
    });
  });

  socket.on('recording_audio', async ({ chatId, isRecording }) => {
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [Number(chatId), socket.userId],
    );
    if (!member) return;
    socket.to(`chat:${Number(chatId)}`).emit('recording_audio', {
      chatId: Number(chatId),
      userId: socket.userId,
      isRecording: Boolean(isRecording),
    });
  });

  socket.on('message_reaction', async ({ messageId, emoji }) => {
    try {
      await toggleMessageReaction(Number(messageId), socket.userId, String(emoji || ''));
    } catch (error) {
      socket.emit('socket_error', { error: error.message || 'تعذر تحديث التفاعل' });
    }
  });

  socket.on('message_delivered', async ({ messageId }) => {
    const message = await get('SELECT * FROM messages WHERE id=?', [Number(messageId)]);
    if (!message) return;
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [message.chat_id, socket.userId],
    );
    if (!member) return;
    await run(
      'UPDATE messages SET status=?,delivered_at=? WHERE id=?',
      ['delivered', now(), Number(messageId)],
    );
    io.to(`chat:${message.chat_id}`).emit('message_delivered', { messageId: message.id });
  });

  socket.on('message_seen', async ({ chatId, messageId }) => {
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [Number(chatId), socket.userId],
    );
    if (!member) return;
    await run(
      'UPDATE messages SET status=?,seen_at=? WHERE id=? AND chat_id=?',
      ['seen', now(), Number(messageId), Number(chatId)],
    );
    io.to(`chat:${Number(chatId)}`).emit('message_seen', {
      chatId: Number(chatId),
      messageId: Number(messageId),
      userId: socket.userId,
    });
  });

  socket.on('disconnect', async () => {
    await run(
      'UPDATE users SET is_online=0,last_seen=? WHERE id=?',
      [now(), socket.userId],
    );
    io.emit('online_status', { userId: socket.userId, isOnline: false, lastSeen: now() });
  });
});

migrate()
  .then(async () => {
    if (process.env.NODE_ENV === 'production' &&
        (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
      throw new Error('Production JWT_SECRET must be at least 32 characters');
    }
    await run("UPDATE users SET role='founder' WHERE lower(email)=?", [FOUNDER_EMAIL]);
    server.listen(port, '0.0.0.0', () => {
      console.log(`Chat server listening on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Server startup failed:', error);
    process.exitCode = 1;
    server.close();
    db.close();
  });
