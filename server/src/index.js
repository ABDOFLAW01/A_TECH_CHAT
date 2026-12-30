const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const {
  INLINE_SAFE_EXTS, MAX_RESOURCE_FILE_SIZE, MAX_TUTOR_FILE_SIZE, MIME_EXT_MAP,
} = require('./upload');
const { Server } = require('socket.io');

const {
  port,
  jwtSecret,
  usedEphemeralSecret,
  webAppUrl,
  corsOrigins,
  uploadsDir,
} = require('./config');
const { db, get, migrate, run } = require('./db');
const { FOUNDER_EMAIL, roleLevel } = require('./roles');
const setupSocket = require('./socket');
const { isValidUploadFilename, verifyUploadSignature } = require('./utils');

const createAuthRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const devicesRouter = require('./routes/devices');
const statusesRouter = require('./routes/statuses');
const communitiesRouter = require('./routes/communities');
const createChatsRouter = require('./routes/chats');
const createAdminRouter = require('./routes/admin');
const createCallsRouter = require('./routes/calls');
const { createTranslationRouter } = require('./routes/translation');
const createLearningRouter = require('./routes/learning');
const { createUploadsRouter } = require('./routes/uploads');
const createTeachersRouter = require('./routes/teachers');
const createTeachingRouter = require('./routes/teaching');
const {
  canAccessChat, provisionApprovedTeacherCommunities,
} = require('./education');

const app = express();
const server = http.createServer(app);
server.requestTimeout = 20 * 60 * 1000;
const io = new Server(server, {
  cors: {
    origin: corsOrigins,
    credentials: true,
  },
});

const { broadcastNewMessage, toggleMessageReaction, connectedUserDisconnect } = setupSocket(io);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", 'https://accounts.google.com'],
      connectSrc: ["'self'", 'https://accounts.google.com', 'https://www.googleapis.com'],
      frameSrc: ["'self'", 'https://accounts.google.com'],
    },
  },
}));
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));

// Authenticated or HMAC-signed upload serving (never publicly exposed)
app.get('/uploads/:filename', async (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!isValidUploadFilename(filename)) {
    return res.status(400).json({ error: 'اسم الملف غير صالح' });
  }

  let authorized = false;
  let currentUser = null;
  let signedAccess = false;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(authHeader.slice(7), jwtSecret);
      currentUser = await get('SELECT * FROM users WHERE id=?', [Number(payload.sub)]);
      authorized = Boolean(currentUser && currentUser.is_active);
    } catch (_error) {
      authorized = false;
    }
  } else if (verifyUploadSignature(filename, req.query.exp, req.query.sig)) {
    authorized = true;
    signedAccess = true;
  }

  if (!authorized) {
    return res.status(401).json({ error: 'غير مصرح بالوصول إلى هذا الملف' });
  }

  const filePath = path.resolve(uploadsDir, filename);
  const relativePath = path.relative(uploadsDir, filePath);
  if (!relativePath || relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath) || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'الملف غير موجود' });
  }
  const attachment = await get(
    'SELECT * FROM attachments WHERE storage_path=? AND status IN (\'ready\',\'processed\')',
    [`/uploads/${filename}`],
  );
  if (attachment?.purpose === 'tutor' &&
      (!currentUser || Number(attachment.user_id) !== Number(currentUser.id) ||
        (currentUser.account_type === 'student' &&
          attachment.education_stage !== currentUser.education_stage))) {
    return res.status(403).json({ error: 'هذا الملف خاص بصاحبه ومرحلته التعليمية' });
  }
  if (attachment?.purpose === 'chat' && currentUser &&
      Number(attachment.user_id) !== Number(currentUser.id)) {
    const membership = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [attachment.chat_id, currentUser.id],
    );
    if (!membership || !(await canAccessChat(currentUser, attachment.chat_id))) {
      return res.status(403).json({ error: 'الملف غير متاح خارج المحادثة أو مرحلتها' });
    }
  }
  if (attachment?.purpose === 'chat' && !currentUser && !signedAccess) {
    return res.status(401).json({ error: 'يجب تسجيل الدخول لفتح مرفق المحادثة' });
  }
  if (attachment?.purpose === 'community_question') {
    if (!currentUser) return res.status(401).json({ error: 'يجب تسجيل الدخول لفتح مرفق السؤال' });
    const membership = await get(
      `SELECT 1 FROM community_members
       WHERE community_id=? AND user_id=? AND status='active'`,
      [attachment.community_id, currentUser.id],
    );
    const community = await get('SELECT owner_teacher_id FROM communities WHERE id=?', [attachment.community_id]);
    const canModerate = roleLevel(currentUser.role) >= 3 && !currentUser.role_frozen;
    if (!membership && Number(community?.owner_teacher_id) !== Number(currentUser.id) && !canModerate) {
      return res.status(403).json({ error: 'مرفق السؤال متاح لأعضاء المجتمع فقط' });
    }
  }
  if (attachment?.purpose === 'community_post') {
    if (!currentUser) return res.status(401).json({ error: 'يجب تسجيل الدخول لفتح مرفق المنشور' });
    const post = await get(
      'SELECT community_id FROM community_posts WHERE id=? AND attachment_id=?',
      [Number(attachment.message_id), attachment.id],
    );
    if (!post) return res.status(403).json({ error: 'مرفق المنشور غير متاح' });
    const membership = await get(
      `SELECT 1 FROM community_members
       WHERE community_id=? AND user_id=? AND status='active'`,
      [post.community_id, currentUser.id],
    );
    const community = await get('SELECT owner_teacher_id FROM communities WHERE id=?', [post.community_id]);
    const canModerate = roleLevel(currentUser.role) >= 3 && !currentUser.role_frozen;
    if (!membership && Number(community?.owner_teacher_id) !== Number(currentUser.id) && !canModerate) {
      return res.status(403).json({ error: 'مرفق المنشور متاح لأعضاء المجتمع فقط' });
    }
  }
  if (attachment?.purpose === 'teacher_post') {
    const post = await get('SELECT teacher_id,status FROM teacher_posts WHERE id=?', [attachment.message_id]);
    const ownerOrAdmin = currentUser &&
      (Number(currentUser.id) === Number(attachment.user_id) || roleLevel(currentUser.role) >= 3);
    if (!post || (post.status !== 'approved' && !ownerOrAdmin && !signedAccess)) {
      return res.status(403).json({ error: 'المحاضرة لم تعتمد أو لا تملك صلاحية عرضها' });
    }
  }

  const ext = path.extname(filename).toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  const inferredMime = Object.entries(MIME_EXT_MAP)
    .find(([, extension]) => extension === ext)?.[0];
  res.setHeader('Content-Type', attachment?.mime_type || inferredMime || 'application/octet-stream');
  res.setHeader('Content-Length', fs.statSync(filePath).size);
  if (!INLINE_SAFE_EXTS.has(ext)) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }
  const fileStream = fs.createReadStream(filePath);
  fileStream.on('error', (error) => {
    if (res.headersSent) res.destroy(error);
    else res.status(error.code === 'ENOENT' ? 404 : 500).json({ error: 'تعذر قراءة الملف' });
  });
  fileStream.pipe(res);
});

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
  </main>
</body>
</html>`);
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chat-server' });
});

app.use(createAuthRouter({ io }));
app.use(usersRouter);
app.use(createTranslationRouter());
app.use(createUploadsRouter());
app.use(createTeachersRouter({ io }));
app.use(createTeachingRouter({ io }));
app.use(createLearningRouter({ io }));
app.use(devicesRouter);
app.use(statusesRouter);
app.use(communitiesRouter);
app.use(createChatsRouter({ broadcastNewMessage, toggleMessageReaction, io }));
app.use(createAdminRouter({ connectedUserDisconnect, io }));
app.use(createCallsRouter({ io }));

app.use((error, req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? req.path === '/api/resources'
          ? `حجم ملف المصدر يجب ألا يتجاوز ${MAX_RESOURCE_FILE_SIZE / (1024 * 1024 * 1024)} جيجابايت`
          : req.path.startsWith('/api/tutor') || req.path.startsWith('/api/chats/')
            ? `حجم الملف أكبر من الحد المسموح (${MAX_TUTOR_FILE_SIZE / (1024 * 1024 * 1024)} جيجابايت)`
            : 'حجم الملف أكبر من 10 ميجابايت'
        : 'تعذر رفع الملف',
    });
  }
  res.status(error.status || 400).json({ error: error.message || 'حدث خطأ' });
});

function start() {
  return migrate()
    .then(async () => {
      if (usedEphemeralSecret) {
        console.warn('WARNING: JWT_SECRET not set; using an ephemeral secret for this session only.');
      }
      await run("UPDATE users SET role='founder' WHERE lower(email)=?", [FOUNDER_EMAIL]);
      const createdRooms = await provisionApprovedTeacherCommunities();
      if (createdRooms.length) {
        console.log(`Backfilled ${createdRooms.length} teacher community room(s).`);
      }
      return new Promise((resolve, reject) => {
        const rejectListen = (error) => {
          server.removeListener('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          server.removeListener('error', rejectListen);
          console.log(`Chat server listening on http://localhost:${port}`);
          resolve();
        };
        server.once('error', rejectListen);
        server.once('listening', onListening);
        server.listen(port, '0.0.0.0');
      });
    });
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. This process PID is ${process.pid}. ` +
      `Find the listener with: Get-NetTCPConnection -LocalPort ${port} -State Listen | ` +
      'Select-Object LocalAddress,LocalPort,OwningProcess. Stop only the confirmed PID, or set PORT to another free port.',
    );
  } else {
    console.error(`HTTP server error (PID ${process.pid}, port ${port}):`, error);
  }
});

let isShuttingDown = false;
function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received; closing HTTP and Socket.io servers.`);
  const forceExit = setTimeout(() => {
    console.error('Graceful shutdown timed out.');
    process.exitCode = 1;
  }, 10000);
  forceExit.unref();
  io.close(() => {
    db.close((error) => {
      clearTimeout(forceExit);
      if (error) {
        console.error('Failed to close SQLite cleanly:', error);
        process.exitCode = 1;
      } else {
        console.log('HTTP, Socket.io, and SQLite closed.');
      }
    });
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  start().catch((error) => {
    console.error('Server startup failed:', error);
    process.exitCode = 1;
    server.close();
    db.close();
  });
}

module.exports = { app, server, io, start };
