const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn, uploadsDir, uploadUrlTtlSeconds } = require('./config');
const { ROLES, roleLevel } = require('./roles');

const MESSAGE_REACTIONS = new Set(['👍', '❤️', '😂', '😮', '😢', '🙏']);

function now() {
  return new Date().toISOString();
}

function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email },
    jwtSecret,
    { expiresIn: jwtExpiresIn },
  );
}

function stripUploadQuery(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const qIndex = rawUrl.indexOf('?');
  return qIndex >= 0 ? rawUrl.slice(0, qIndex) : rawUrl;
}

function computeFileSignature(filename, exp) {
  return crypto
    .createHmac('sha256', jwtSecret)
    .update(`upload:${filename}:${exp}`)
    .digest('hex');
}

function isValidUploadFilename(filename) {
  return typeof filename === 'string' &&
    /^[a-zA-Z0-9._-]+$/.test(filename) &&
    !filename.includes('..');
}

function signUploadUrl(rawUrl) {
  const cleanUrl = stripUploadQuery(rawUrl);
  if (!cleanUrl || !cleanUrl.startsWith('/uploads/')) return cleanUrl || null;
  const filename = path.basename(cleanUrl);
  if (!isValidUploadFilename(filename)) return null;
  const exp = Math.floor(Date.now() / 1000) + uploadUrlTtlSeconds;
  const sig = computeFileSignature(filename, exp);
  return `/uploads/${filename}?exp=${exp}&sig=${sig}`;
}

function verifyUploadSignature(filename, expRaw, sigRaw) {
  if (!isValidUploadFilename(filename)) return false;
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (typeof sigRaw !== 'string' || !/^[0-9a-f]{64}$/.test(sigRaw)) return false;
  const expected = Buffer.from(computeFileSignature(filename, exp), 'hex');
  const supplied = Buffer.from(sigRaw, 'hex');
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}

function safeUnlinkUpload(rawUrl) {
  const cleanUrl = stripUploadQuery(rawUrl);
  if (!cleanUrl.startsWith('/uploads/')) return;
  const filename = path.basename(cleanUrl);
  if (!isValidUploadFilename(filename)) return;
  const filePath = path.join(uploadsDir, filename);
  if (path.dirname(filePath) !== uploadsDir) return;
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  const thumbPath = `${filePath}.thumb.jpg`;
  if (path.dirname(thumbPath) === uploadsDir && fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: signUploadUrl(row.avatar_url),
    coverUrl: signUploadUrl(row.cover_url),
    about: row.about || '',
    location: row.location || '',
    language: row.language || 'ar',
    role: row.role || 'user',
    roleLabel: ROLES[row.role || 'user']?.label || 'عضو',
    roleLevel: roleLevel(row.role),
    roleFrozen: Boolean(row.role_frozen),
    accountType: row.account_type || 'student',
    educationStage: row.education_stage || '',
    educationTrack: row.education_track || 'general',
    teacherApprovalStatus: row.teacher_approval_status || 'not_required',
    emailVerified: Boolean(row.email_verified),
    phoneVerified: Boolean(row.phone_verified),
    theme: row.theme || 'light',
    accentColor: row.accent_color || '#7791f4',
    isOnline: Boolean(row.is_online),
    lastSeen: row.last_seen,
  };
}

function decorateMessage(message) {
  if (!message) return null;
  return {
    ...message,
    file_url: signUploadUrl(message.file_url),
    sender_avatar_url: signUploadUrl(message.sender_avatar_url),
  };
}

function decorateChat(chat) {
  if (!chat) return null;
  return {
    ...chat,
    peer_avatar: signUploadUrl(chat.peer_avatar),
  };
}

function canManageTarget(actor, target) {
  return actor.id !== target.id && roleLevel(target.role) < roleLevel(actor.role);
}

function activeStatus(user) {
  return Boolean(user.is_active) &&
    (!user.suspended_until || new Date(user.suspended_until).getTime() <= Date.now());
}

function hashOtp(contact, code) {
  return crypto.createHmac('sha256', jwtSecret)
    .update(`${contact}:${code}`)
    .digest('hex');
}

function isValidHexColor(color) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color);
}

module.exports = {
  MESSAGE_REACTIONS,
  now,
  signToken,
  stripUploadQuery,
  isValidUploadFilename,
  signUploadUrl,
  verifyUploadSignature,
  safeUnlinkUpload,
  publicUser,
  decorateMessage,
  decorateChat,
  canManageTarget,
  activeStatus,
  hashOtp,
  isValidHexColor,
};
