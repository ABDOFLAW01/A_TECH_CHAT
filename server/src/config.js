require('dotenv').config();

const crypto = require('crypto');
const path = require('path');

const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);
const rawJwtSecret = String(process.env.JWT_SECRET || '').trim();

if (isProduction && rawJwtSecret.length < 32) {
  throw new Error('Production JWT_SECRET must be at least 32 characters');
}

const jwtSecret = rawJwtSecret || crypto.randomBytes(32).toString('hex');
const usedEphemeralSecret = !rawJwtSecret;
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
const webAppUrl = process.env.WEB_APP_URL || 'http://localhost:5173';
const founderEmail = String(process.env.FOUNDER_EMAIL || '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(founderEmail)) {
  throw new Error('FOUNDER_EMAIL must be set to a valid email address in server/.env');
}
const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();

const corsOrigins = [...new Set([
  webAppUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
])];

const smtpHost = String(process.env.SMTP_HOST || '').trim();
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpSecure = String(process.env.SMTP_SECURE || '').trim().toLowerCase() === 'true';
const smtpUser = String(process.env.SMTP_USER || '').trim();
const smtpPass = String(process.env.SMTP_PASS || '').trim();
const smtpFrom = String(process.env.SMTP_FROM || '').trim();

const uploadsDir = path.join(__dirname, '..', 'uploads');
const maxMessageLength = Number(process.env.MAX_MESSAGE_LENGTH || 4000);
const uploadUrlTtlSeconds = Number(process.env.UPLOAD_URL_TTL_SECONDS || 24 * 60 * 60);
const defaultStunUrls = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];
const stunUrls = String(process.env.STUN_URLS || '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);
const turnUrls = String(process.env.TURN_URLS || '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);
const turnSharedSecret = String(process.env.TURN_SHARED_SECRET || '').trim();
const turnCredentialTtlSeconds = Number(process.env.TURN_CREDENTIAL_TTL_SECONDS || 3600);

if (stunUrls.some((url) => !/^stuns?:/i.test(url))) {
  throw new Error('STUN_URLS must contain only stun: or stuns: URLs');
}
if (turnUrls.some((url) => !/^turns?:/i.test(url))) {
  throw new Error('TURN_URLS must contain only turn: or turns: URLs');
}
if (Boolean(turnUrls.length) !== Boolean(turnSharedSecret)) {
  throw new Error('TURN_URLS and TURN_SHARED_SECRET must be configured together');
}
if (!Number.isSafeInteger(turnCredentialTtlSeconds) ||
    turnCredentialTtlSeconds < 60 || turnCredentialTtlSeconds > 86400) {
  throw new Error('TURN_CREDENTIAL_TTL_SECONDS must be between 60 and 86400');
}

module.exports = {
  isProduction,
  port,
  jwtSecret,
  usedEphemeralSecret,
  jwtExpiresIn,
  webAppUrl,
  founderEmail,
  googleClientId,
  corsOrigins,
  smtpHost,
  smtpPort,
  smtpSecure,
  smtpUser,
  smtpPass,
  smtpFrom,
  uploadsDir,
  maxMessageLength,
  uploadUrlTtlSeconds,
  stunUrls: stunUrls.length ? stunUrls : defaultStunUrls,
  turnUrls,
  turnSharedSecret,
  turnCredentialTtlSeconds,
};
