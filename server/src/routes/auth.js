const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { get, run } = require('../db');
const { FOUNDER_EMAIL } = require('../roles');
const { googleClientId } = require('../config');
const { OAuth2Client } = require('google-auth-library');
const { emailTransport, smtpConfigurationError, issueEmailVerification, issuePasswordReset } = require('../email');
const { otpRequestLimiter, otpVerifyLimiter, loginLimiter, registerLimiter } = require('../middleware');
const { hashOtp, now, publicUser, signToken } = require('../utils');

const router = express.Router();
const googleClient = new OAuth2Client(googleClientId || undefined);

router.post('/api/auth/otp/request', otpRequestLimiter, async (req, res) => {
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

router.post('/api/auth/otp/verify', otpVerifyLimiter, async (req, res) => {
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

router.post('/api/auth/register', registerLimiter, async (req, res) => {
  if (!emailTransport) {
    return res.status(503).json({
      error: smtpConfigurationError(),
    });
  }
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({ error: 'الاسم يجب أن يكون بين حرفين و50 حرفًا' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
    }
    if (password.length < 10) {
      return res.status(400).json({ error: 'كلمة المرور يجب ألا تقل عن 10 أحرف' });
    }
    const existing = await get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(409).json({ error: 'البريد مسجل بالفعل' });
    const passwordHash = await bcrypt.hash(password, 12);
    const createdAt = now();
    const result = await run(
      "INSERT INTO users(name,email,password_hash,avatar_url,is_online,last_seen,created_at,email_verified,theme,role) VALUES(?,?,?,?,0,?,?,0,'dark',?)",
      [name, email, passwordHash, null, createdAt, createdAt,
        email === FOUNDER_EMAIL ? 'founder' : 'user'],
    );
    const user = await get('SELECT * FROM users WHERE id = ?', [result.id]);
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

router.post('/api/auth/login', loginLimiter, async (req, res) => {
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

router.post('/api/auth/google', loginLimiter, async (req, res) => {
  if (!googleClientId) {
    return res.status(503).json({ error: 'تسجيل Google غير مفعّل. أضف GOOGLE_CLIENT_ID إلى إعدادات السيرفر.' });
  }
  const credential = String(req.body.credential || '');
  if (!credential || credential.length > 10000) {
    return res.status(400).json({ error: 'بيانات تسجيل Google غير صالحة' });
  }
  let googleUser;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });
    googleUser = ticket.getPayload();
  } catch (_error) {
    return res.status(401).json({ error: 'تعذر التحقق من حساب Google' });
  }
  const email = String(googleUser?.email || '').trim().toLowerCase();
  const name = String(googleUser?.name || '').trim().slice(0, 50) || email.split('@')[0];
  if (!googleUser?.email_verified || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(401).json({ error: 'يجب استخدام بريد Google مؤكد' });
  }
  let user = await get('SELECT * FROM users WHERE email=?', [email]);
  if (user && user.is_active !== 1) {
    return res.status(403).json({ error: 'الحساب موقوف. تواصل مع الإدارة' });
  }
  if (!user) {
    const createdAt = now();
    const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    const result = await run(
      `INSERT INTO users(name,email,password_hash,avatar_url,is_online,last_seen,created_at,email_verified,theme,role)
       VALUES(?,?,?,?,0,?,?,1,'dark',?)`,
      [
        name,
        email,
        randomPasswordHash,
        googleUser.picture || null,
        createdAt,
        createdAt,
        email === FOUNDER_EMAIL ? 'founder' : 'user',
      ],
    );
    user = await get('SELECT * FROM users WHERE id=?', [result.id]);
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.post('/api/auth/password-reset/request', otpRequestLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'أدخل بريدًا إلكترونيًا صالحًا' });
  }
  const user = await get(
    'SELECT * FROM users WHERE email=? AND email_verified=1 AND is_active=1',
    [email],
  );
  if (user) {
    try {
      await issuePasswordReset(user);
    } catch (error) {
      res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رمز إعادة التعيين' });
      return;
    }
  }
  res.json({
    ok: true,
    message: 'إذا كان البريد مسجلًا ومؤكدًا، فستصلك تعليمات إعادة تعيين كلمة المرور',
  });
});

router.post('/api/auth/password-reset/confirm', otpVerifyLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  const newPassword = String(req.body.newPassword || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'أدخل البريد ورمز إعادة التعيين المكوّن من 6 أرقام' });
  }
  if (newPassword.length < 10) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف' });
  }
  const contact = `password-reset:${email}`;
  const challenge = await get(
    'SELECT * FROM otp_codes WHERE contact=? ORDER BY id DESC LIMIT 1',
    [contact],
  );
  if (!challenge || challenge.attempts >= 5 ||
      new Date(challenge.expires_at).getTime() < Date.now()) {
    await run('DELETE FROM otp_codes WHERE contact=?', [contact]);
    return res.status(401).json({ error: 'رمز إعادة التعيين منتهي أو غير صالح' });
  }
  const expected = Buffer.from(challenge.code, 'hex');
  const supplied = Buffer.from(hashOtp(contact, code), 'hex');
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    await run('UPDATE otp_codes SET attempts=attempts+1 WHERE id=?', [challenge.id]);
    return res.status(401).json({ error: 'رمز إعادة التعيين غير صحيح' });
  }
  const user = await get(
    'SELECT * FROM users WHERE email=? AND email_verified=1 AND is_active=1',
    [email],
  );
  if (!user) {
    await run('DELETE FROM otp_codes WHERE contact=?', [contact]);
    return res.status(401).json({ error: 'تعذر إعادة تعيين كلمة المرور لهذا الحساب' });
  }
  await run('UPDATE users SET password_hash=? WHERE id=?', [
    await bcrypt.hash(newPassword, 12),
    user.id,
  ]);
  await run('DELETE FROM otp_codes WHERE contact=?', [contact]);
  res.json({ ok: true, message: 'تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.' });
});

module.exports = router;
