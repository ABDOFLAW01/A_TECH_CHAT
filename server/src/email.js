const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { smtpHost, smtpPort, smtpSecure, smtpUser, smtpPass, smtpFrom } = require('./config');
const { run } = require('./db');
const { hashOtp, now } = require('./utils');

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

async function issuePasswordReset(user) {
  if (!emailTransport) {
    const error = new Error(smtpConfigurationError());
    error.status = 503;
    throw error;
  }
  const code = crypto.randomInt(100000, 1000000).toString();
  const contact = `password-reset:${user.email}`;
  await run('DELETE FROM otp_codes WHERE contact=?', [contact]);
  await run(
    'INSERT INTO otp_codes(contact,code,expires_at,attempts,created_at) VALUES(?,?,?,?,?)',
    [contact, hashOtp(contact, code), new Date(Date.now() + 10 * 60 * 1000).toISOString(), 0, now()],
  );
  try {
    await emailTransport.sendMail({
      from: smtpFrom || smtpUser,
      to: user.email,
      subject: 'A_TECH_CHAT - إعادة تعيين كلمة المرور',
      text: `رمز إعادة تعيين كلمة المرور هو ${code}. تنتهي صلاحيته خلال 10 دقائق. لا تشارك الرمز مع أحد.`,
      html: `<div dir="rtl" style="font-family:Arial,sans-serif"><h2>A_TECH_CHAT</h2><p>رمز إعادة تعيين كلمة المرور:</p><strong style="font-size:30px;letter-spacing:8px">${code}</strong><p>ينتهي الرمز خلال 10 دقائق ولا تشاركه مع أحد.</p></div>`,
    });
  } catch (error) {
    await run('DELETE FROM otp_codes WHERE contact=?', [contact]);
    error.status = 502;
    throw error;
  }
}

module.exports = {
  emailTransport,
  smtpConfigurationError,
  issueEmailVerification,
  issuePasswordReset,
};
