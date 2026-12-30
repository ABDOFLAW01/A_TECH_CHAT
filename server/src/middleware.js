const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { jwtSecret } = require('./config');
const { get, run } = require('./db');
const { roleLevel } = require('./roles');
const { now } = require('./utils');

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
    if (req.currentUser.account_status === 'suspended_attendance') {
      return res.status(403).json({ error: 'الحساب مجمد بسبب الغياب؛ راجع الأستاذ أو الإدارة للاعتراض' });
    }
    if (req.currentUser.account_type === 'teacher' &&
        req.currentUser.teacher_approval_status === 'approved' &&
        req.currentUser.role === 'user') {
      await run(
        `UPDATE users SET role='teacher' WHERE id=? AND account_type='teacher'
         AND teacher_approval_status='approved' AND role='user'`,
        [req.userId],
      );
      req.currentUser.role = 'teacher';
    }
    if (req.currentUser.account_type === 'teacher' &&
        req.currentUser.teacher_approval_status !== 'approved') {
      return res.status(403).json({ error: 'حساب المعلم ينتظر موافقة الإدارة' });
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

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'حاول مجددًا بعد 15 دقيقة' },
});
const whatsappOtpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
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

module.exports = {
  authMiddleware,
  requireRank,
  adminMiddleware,
  writeAdminLog,
  otpRequestLimiter,
  whatsappOtpRequestLimiter,
  otpVerifyLimiter,
  loginLimiter,
  registerLimiter,
};
