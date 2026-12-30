const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { get, run } = require('../db');
const { FOUNDER_EMAIL } = require('../roles');
const { googleClientId } = require('../config');
const { OAuth2Client } = require('google-auth-library');
const { emailTransport, smtpConfigurationError, issueEmailVerification, issuePasswordReset } = require('../email');
const {
  authMiddleware, otpRequestLimiter, whatsappOtpRequestLimiter, otpVerifyLimiter, loginLimiter, registerLimiter,
} = require('../middleware');
const { hashOtp, now, publicUser, signToken } = require('../utils');
const {
  EDUCATION_STAGES, EDUCATION_TRACKS, normalizeOfferings, saveTeacherOfferings,
} = require('../education');
const { normalizePhone, generateVerificationCode, sendWhatsAppOtp } = require('../whatsapp');

const googleClient = new OAuth2Client(googleClientId || undefined);

function createAuthRouter({ io } = {}) {
const router = express.Router();

async function createTeacherApplication(user) {
  const createdAt = now();
  await run(
    `INSERT INTO teacher_applications(user_id,status,created_at) VALUES(?,'pending',?)`,
    [user.id, createdAt],
  );
  const founder = await get('SELECT id FROM users WHERE lower(email)=?', [FOUNDER_EMAIL]);
  if (!founder) return;
  const payload = JSON.stringify({ userId: user.id, name: user.name, email: user.email });
  const notification = await run(
    `INSERT INTO admin_notifications(recipient_id,type,payload,created_at)
     VALUES(?,'teacher_application',?,?)`,
    [founder.id, payload, createdAt],
  );
  io?.to(String(founder.id)).emit('admin_notification', {
    id: notification.id,
    type: 'teacher_application',
    payload: JSON.parse(payload),
    createdAt,
  });
}

async function issueWhatsAppVerification(user, phone) {
  const recent = await get(
    `SELECT COUNT(*) AS count FROM whatsapp_verifications
     WHERE phone_e164=? AND created_at>=?`,
    [phone, new Date(Date.now() - 15 * 60 * 1000).toISOString()],
  );
  if (Number(recent?.count || 0) >= 3) {
    const error = new Error('تم طلب رموز كثيرة لهذا الرقم؛ حاول بعد 15 دقيقة');
    error.status = 429;
    throw error;
  }
  const code = generateVerificationCode();
  const createdAt = now();
  const verification = await run(
    `INSERT INTO whatsapp_verifications(
      user_id,phone_e164,code_hash,expires_at,attempts,provider_status,created_at
    ) VALUES(?,?,?,?,0,'sending',?)`,
    [user.id, phone, hashOtp(phone, code), new Date(Date.now() + 5 * 60 * 1000).toISOString(), createdAt],
  );
  let delivery;
  try {
    delivery = await sendWhatsAppOtp(phone, code);
  } catch (error) {
    console.error('WhatsApp OTP delivery failed', { verificationId: verification.id, error: error.message });
    delivery = { status: 'fallback_queued' };
  }
  await run(
    'UPDATE whatsapp_verifications SET provider_status=? WHERE id=?',
    [delivery.status, verification.id],
  );
  if (delivery.status === 'fallback_queued') {
    await run(
      `INSERT INTO whatsapp_delivery_queue(user_id,phone_e164,verification_id,status,created_at)
       VALUES(?,?,?,'pending',?)`,
      [user.id, phone, verification.id, createdAt],
    );
  }
  return {
    expiresInSeconds: 300,
    deliveryPending: delivery.status === 'fallback_queued',
    developmentMode: delivery.developmentMode === true,
  };
}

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
  if (verifiedUser.student_phone_e164 && !verifiedUser.phone_verified) {
    return res.status(202).json({
      phoneVerificationRequired: true,
      emailVerified: true,
      phone: verifiedUser.student_phone_e164,
    });
  }
  if (verifiedUser.account_type === 'teacher') {
    return res.status(202).json({
      approvalPending: true,
      message: verifiedUser.teacher_approval_status === 'rejected'
        ? 'تم رفض طلب المعلم. تواصل مع الإدارة لمعرفة التفاصيل.'
        : 'تم تأكيد بريدك، وحساب المعلم ينتظر موافقة الإدارة.',
    });
  }
  res.json({ token: signToken(verifiedUser), user: publicUser(verifiedUser) });
});

router.post('/api/auth/whatsapp-otp/request', whatsappOtpRequestLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = email
    ? await get('SELECT * FROM users WHERE email=?', [email])
    : null;
  if (!user || !user.student_phone_e164 || user.phone_verified) {
    return res.status(404).json({ error: 'تعذر إرسال رمز التحقق لهذا الحساب' });
  }
  try {
    const delivery = await issueWhatsAppVerification(user, user.student_phone_e164);
    res.json({ ok: true, phone: user.student_phone_e164, ...delivery });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رمز واتساب' });
  }
});

router.post('/api/auth/whatsapp-otp/verify', otpVerifyLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'أدخل البريد ورمز واتساب المكوّن من 6 أرقام' });
  }
  const user = await get('SELECT * FROM users WHERE email=?', [email]);
  if (!user?.student_phone_e164) {
    return res.status(404).json({ error: 'تعذر التحقق من رقم الهاتف' });
  }
  const challenge = await get(
    `SELECT * FROM whatsapp_verifications WHERE phone_e164=? AND user_id=?
     ORDER BY id DESC LIMIT 1`,
    [user.student_phone_e164, user.id],
  );
  if (!challenge || challenge.verified_at || challenge.attempts >= 5 ||
      new Date(challenge.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'رمز واتساب منتهي أو غير صالح؛ اطلب رمزًا جديدًا' });
  }
  const expected = Buffer.from(challenge.code_hash, 'hex');
  const supplied = Buffer.from(hashOtp(user.student_phone_e164, code), 'hex');
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    await run('UPDATE whatsapp_verifications SET attempts=attempts+1 WHERE id=?', [challenge.id]);
    return res.status(401).json({ error: 'رمز واتساب غير صحيح' });
  }
  await run(
    'UPDATE whatsapp_verifications SET verified_at=?,provider_status=? WHERE id=?',
    [now(), 'verified', challenge.id],
  );
  await run('UPDATE users SET phone_verified=1 WHERE id=?', [user.id]);
  const verifiedUser = await get('SELECT * FROM users WHERE id=?', [user.id]);
  if (!verifiedUser.email_verified) {
    return res.status(202).json({ emailVerificationRequired: true });
  }
  if (verifiedUser.account_type === 'teacher' &&
      verifiedUser.teacher_approval_status !== 'approved') {
    return res.status(202).json({
      approvalPending: true,
      message: 'تم التحقق من رقمك، وحساب المعلم ينتظر موافقة الإدارة.',
    });
  }
  res.json({ token: signToken(verifiedUser), user: publicUser(verifiedUser) });
});

router.post('/api/auth/whatsapp-otp/link/request', authMiddleware, whatsappOtpRequestLimiter, async (req, res) => {
  const phone = normalizePhone(req.body.countryCode, req.body.phoneNumber);
  if (!phone) return res.status(400).json({ error: 'أدخل رقم واتساب صالحًا مع رمز الدولة' });
  if (phone === req.currentUser.student_phone_e164 && req.currentUser.phone_verified) {
    return res.status(409).json({ error: 'رقم واتساب هذا موثّق بالفعل' });
  }
  const existing = await get(
    `SELECT id FROM users
     WHERE (student_phone_e164=? OR parent_phone_e164=?) AND id!=?`,
    [phone, phone, req.userId],
  );
  if (existing || phone === req.currentUser.parent_phone_e164) {
    return res.status(409).json({ error: 'رقم واتساب مرتبط بحساب آخر بالفعل' });
  }
  try {
    const delivery = await issueWhatsAppVerification(req.currentUser, phone);
    res.json({
      ok: true,
      phone,
      expiresInSeconds: delivery.expiresInSeconds,
      deliveryPending: delivery.deliveryPending,
      developmentMode: delivery.developmentMode,
    });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رمز واتساب' });
  }
});

router.post('/api/auth/whatsapp-otp/link/verify', authMiddleware, otpVerifyLimiter, async (req, res) => {
  const phone = String(req.body.phone || '').trim();
  const code = String(req.body.code || '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'أدخل رقم واتساب ورمزًا صحيحين' });
  }
  const challenge = await get(
    `SELECT * FROM whatsapp_verifications WHERE phone_e164=? AND user_id=?
     ORDER BY id DESC LIMIT 1`,
    [phone, req.userId],
  );
  if (!challenge || challenge.verified_at || challenge.attempts >= 5 ||
      new Date(challenge.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'رمز واتساب منتهي أو غير صالح؛ اطلب رمزًا جديدًا' });
  }
  const expected = Buffer.from(challenge.code_hash, 'hex');
  const supplied = Buffer.from(hashOtp(phone, code), 'hex');
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    await run('UPDATE whatsapp_verifications SET attempts=attempts+1 WHERE id=?', [challenge.id]);
    return res.status(401).json({ error: 'رمز واتساب غير صحيح' });
  }
  await run('BEGIN IMMEDIATE');
  try {
    const existing = await get(
      `SELECT id FROM users
       WHERE (student_phone_e164=? OR parent_phone_e164=?) AND id!=?`,
      [phone, phone, req.userId],
    );
    if (existing || phone === req.currentUser.parent_phone_e164) {
      await run('ROLLBACK');
      return res.status(409).json({ error: 'رقم واتساب مرتبط بحساب آخر بالفعل' });
    }
    await run(
      'UPDATE whatsapp_verifications SET verified_at=?,provider_status=? WHERE id=? AND verified_at IS NULL',
      [now(), 'verified', challenge.id],
    );
    await run('UPDATE users SET student_phone_e164=?,phone_verified=1 WHERE id=?', [phone, req.userId]);
    await run('COMMIT');
  } catch (error) {
    await run('ROLLBACK');
    throw error;
  }
  const updatedUser = await get('SELECT * FROM users WHERE id=?', [req.userId]);
  res.json({ ok: true, phoneVerified: true, user: publicUser(updatedUser) });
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
    const accountType = String(req.body.accountType || 'student');
    const educationStage = String(req.body.educationStage || '');
    const educationTrack = String(req.body.educationTrack || 'general');
    const phone = normalizePhone(req.body.phoneCountryCode, req.body.phoneNumber);
    const parentPhone = req.body.parentPhoneNumber
      ? normalizePhone(req.body.parentPhoneCountryCode, req.body.parentPhoneNumber)
      : null;
    const dataConsent = req.body.dataConsent === true;
    const parentConsent = req.body.parentConsent === true;
    const offeringResult = normalizeOfferings(req.body.offerings);
    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({ error: 'الاسم يجب أن يكون بين حرفين و50 حرفًا' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
    }
    if (password.length < 10) {
      return res.status(400).json({ error: 'كلمة المرور يجب ألا تقل عن 10 أحرف' });
    }
    if (!['student', 'teacher'].includes(accountType)) {
      return res.status(400).json({ error: 'نوع الحساب غير صالح' });
    }
    if (accountType === 'student' && !EDUCATION_STAGES.includes(educationStage)) {
      return res.status(400).json({ error: 'اختر المرحلة التعليمية' });
    }
    if (!phone || (accountType === 'student' &&
        (!parentPhone || parentPhone === phone || !dataConsent || !parentConsent)) ||
        (accountType === 'student' && !EDUCATION_TRACKS.includes(educationTrack)) ||
        (accountType === 'teacher' && offeringResult.error)) {
      return res.status(400).json({
        error: accountType === 'teacher'
          ? offeringResult.error || 'أدخل رقم واتساب صالحًا'
          : 'أدخل رقم هاتف مصري/دولي صالحًا ورقم ولي الأمر ووافق على سياسة البيانات',
      });
    }
    const existing = await get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(409).json({ error: 'البريد مسجل بالفعل' });
    const phoneExists = await get(
      'SELECT id FROM users WHERE student_phone_e164=? OR parent_phone_e164=?',
      [phone, phone],
    );
    if (phoneExists) return res.status(409).json({ error: 'رقم الهاتف مسجل بالفعل' });
    const passwordHash = await bcrypt.hash(password, 12);
    const createdAt = now();
    const result = await run(
      `INSERT INTO users(
        name,email,password_hash,avatar_url,is_online,last_seen,created_at,email_verified,theme,role,
        account_type,education_stage,teacher_approval_status,education_track,student_phone_e164,
        parent_phone_e164,data_consent,parent_consent
       ) VALUES(?,?,?,?,0,?,?,0,'dark',?,?,?,?,?,?,?,?,?)`,
      [
        name, email, passwordHash, null, createdAt, createdAt,
        email === FOUNDER_EMAIL ? 'founder' : 'user',
        accountType, accountType === 'student' ? educationStage : '',
        accountType === 'teacher' ? 'pending' : 'not_required',
        accountType === 'student' ? educationTrack : '',
        phone,
        parentPhone,
        dataConsent ? 1 : 0,
        parentConsent ? 1 : 0,
      ],
    );
    const user = await get('SELECT * FROM users WHERE id = ?', [result.id]);
    try {
      await issueEmailVerification(user);
      const whatsappDelivery = await issueWhatsAppVerification(user, phone);
      if (accountType === 'teacher') {
        await saveTeacherOfferings(user.id, offeringResult.offerings);
        await createTeacherApplication(user);
      }
      res.status(201).json({
        verificationRequired: true,
        phoneVerificationRequired: true,
        approvalPending: accountType === 'teacher',
        email: user.email,
        whatsappDelivery,
        message: 'أرسلنا رمز تأكيد إلى بريدك ورقم واتساب.',
      });
    } catch (error) {
      await run('DELETE FROM otp_codes WHERE contact=?', [email]);
      await run('DELETE FROM whatsapp_verifications WHERE user_id=?', [user.id]);
      await run('DELETE FROM whatsapp_delivery_queue WHERE user_id=?', [user.id]);
      await run('DELETE FROM users WHERE id=?', [user.id]);
      throw error;
    }
  } catch (error) {
    const status = error.status || (error.code === 'SQLITE_CONSTRAINT' ? 409 : 500);
    res.status(status).json({
      error: error.status ? error.message : 'تعذر إنشاء الحساب',
    });
  }
});

router.post('/api/auth/login', loginLimiter, async (req, res) => {
  const identifier = String(req.body.email || req.body.phone || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = identifier.startsWith('+')
    ? await get('SELECT * FROM users WHERE student_phone_e164=?', [identifier])
    : await get('SELECT * FROM users WHERE email=?', [identifier]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
  }
  if (!user.is_active) return res.status(403).json({ error: 'الحساب موقوف. تواصل مع الإدارة' });
  if (!user.email_verified) {
    return res.status(403).json({ error: 'أكد بريدك الإلكتروني قبل تسجيل الدخول' });
  }
  if (user.student_phone_e164 && !user.phone_verified) {
    return res.status(403).json({ error: 'تحقق من رقم واتساب قبل تسجيل الدخول' });
  }
  if (user.account_status === 'suspended_attendance') {
    return res.status(403).json({ error: 'تم تجميد الحساب بسبب الغياب. تواصل مع الأستاذ أو الإدارة للاعتراض.' });
  }
  if (user.account_type === 'teacher' && user.teacher_approval_status !== 'approved') {
    return res.status(403).json({
      error: user.teacher_approval_status === 'rejected'
        ? 'تم رفض طلب المعلم. تواصل مع الإدارة.'
        : 'حساب المعلم ينتظر موافقة الإدارة',
    });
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
    const accountType = String(req.body.accountType || '');
    const educationStage = String(req.body.educationStage || '');
    const educationTrack = String(req.body.educationTrack || 'general');
    let phone;
    let parentPhone;
    let offeringResult;
    try {
      phone = normalizePhone(req.body.phoneCountryCode, req.body.phoneNumber);
      parentPhone = req.body.parentPhoneNumber
        ? normalizePhone(req.body.parentPhoneCountryCode, req.body.parentPhoneNumber)
        : null;
      offeringResult = normalizeOfferings(req.body.offerings);
    } catch (error) {
      return res.status(400).json({ error: error.message || 'رقم الهاتف غير صالح' });
    }
    if (!['student', 'teacher'].includes(accountType)) {
      return res.status(202).json({
        needsProfileSetup: true,
        email,
        name,
      });
    }
    if (!phone || (accountType === 'student' &&
        (!EDUCATION_STAGES.includes(educationStage) || !EDUCATION_TRACKS.includes(educationTrack) ||
          !parentPhone || parentPhone === phone || req.body.dataConsent !== true ||
          req.body.parentConsent !== true)) || (accountType === 'teacher' && offeringResult.error)) {
      return res.status(400).json({
        error: offeringResult.error || 'أدخل أرقامًا صالحة وأكمل بيانات المرحلة والموافقة المطلوبة',
      });
    }
    const phoneExists = await get(
      'SELECT id FROM users WHERE student_phone_e164=? OR parent_phone_e164=?',
      [phone, phone],
    );
    if (phoneExists) return res.status(409).json({ error: 'رقم الهاتف مسجل بالفعل' });
    const createdAt = now();
    const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    const result = await run(
      `INSERT INTO users(
        name,email,password_hash,avatar_url,is_online,last_seen,created_at,email_verified,theme,role,
        account_type,education_stage,teacher_approval_status,education_track,
        student_phone_e164,parent_phone_e164,data_consent,parent_consent
       ) VALUES(?,?,?,?,0,?,?,1,'dark',?,?,?,?,?,?,?,?,?)`,
      [
        name,
        email,
        randomPasswordHash,
        googleUser.picture || null,
        createdAt,
        createdAt,
        email === FOUNDER_EMAIL ? 'founder' : 'user',
        accountType,
        accountType === 'student' ? educationStage : '',
        accountType === 'teacher' ? 'pending' : 'not_required',
        accountType === 'student' ? educationTrack : '',
        phone,
        parentPhone,
        req.body.dataConsent === true ? 1 : 0,
        req.body.parentConsent === true ? 1 : 0,
      ],
    );
    user = await get('SELECT * FROM users WHERE id=?', [result.id]);
    try {
      const delivery = await issueWhatsAppVerification(user, phone);
      if (accountType === 'teacher') {
        await saveTeacherOfferings(user.id, offeringResult.offerings);
        await createTeacherApplication(user);
      }
      return res.status(202).json({
        phoneVerificationRequired: true,
        phone,
        message: 'أرسلنا رمز تحقق إلى رقم واتساب المسجل.',
        developmentMode: delivery.developmentMode === true,
      });
    } catch (error) {
      await run('DELETE FROM whatsapp_verifications WHERE user_id=?', [user.id]);
      await run('DELETE FROM whatsapp_delivery_queue WHERE user_id=?', [user.id]);
      await run('DELETE FROM users WHERE id=?', [user.id]);
      return res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رمز واتساب' });
    }
  }
  if (user.student_phone_e164 && !user.phone_verified) {
    return res.status(202).json({
      phoneVerificationRequired: true,
      phone: user.student_phone_e164,
    });
  }
  if (user.account_type === 'teacher' && user.teacher_approval_status !== 'approved') {
    return res.status(202).json({
      approvalPending: true,
      message: user.teacher_approval_status === 'rejected'
        ? 'تم رفض طلب المعلم. تواصل مع الإدارة لمعرفة التفاصيل.'
        : 'حساب المعلم ينتظر موافقة الإدارة.',
    });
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

return router;
}

module.exports = createAuthRouter;
