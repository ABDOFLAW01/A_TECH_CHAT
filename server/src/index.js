const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const multer = require('multer');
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
const { FOUNDER_EMAIL } = require('./roles');
const setupSocket = require('./socket');
const { INLINE_SAFE_EXTS } = require('./upload');
const { isValidUploadFilename, verifyUploadSignature } = require('./utils');

const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const devicesRouter = require('./routes/devices');
const statusesRouter = require('./routes/statuses');
const communitiesRouter = require('./routes/communities');
const createChatsRouter = require('./routes/chats');
const createAdminRouter = require('./routes/admin');
const createCallsRouter = require('./routes/calls');

const app = express();
const server = http.createServer(app);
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
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(authHeader.slice(7), jwtSecret);
      const user = await get('SELECT is_active FROM users WHERE id=?', [Number(payload.sub)]);
      authorized = Boolean(user && user.is_active);
    } catch (_error) {
      authorized = false;
    }
  } else if (verifyUploadSignature(filename, req.query.exp, req.query.sig)) {
    authorized = true;
  }

  if (!authorized) {
    return res.status(401).json({ error: 'غير مصرح بالوصول إلى هذا الملف' });
  }

  const filePath = path.join(uploadsDir, filename);
  if (path.dirname(filePath) !== uploadsDir || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'الملف غير موجود' });
  }

  const ext = path.extname(filename).toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (!INLINE_SAFE_EXTS.has(ext)) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }
  res.sendFile(filePath);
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

app.use(authRouter);
app.use(usersRouter);
app.use(devicesRouter);
app.use(statusesRouter);
app.use(communitiesRouter);
app.use(createChatsRouter({ broadcastNewMessage, toggleMessageReaction, io }));
app.use(createAdminRouter({ connectedUserDisconnect, io }));
app.use(createCallsRouter({ io }));

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? 'حجم الملف أكبر من 10 ميجابايت'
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
      return new Promise((resolve) => {
        server.listen(port, '0.0.0.0', () => {
          console.log(`Chat server listening on http://localhost:${port}`);
          resolve();
        });
      });
    });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Server startup failed:', error);
    process.exitCode = 1;
    server.close();
    db.close();
  });
}

module.exports = { app, server, io, start };
