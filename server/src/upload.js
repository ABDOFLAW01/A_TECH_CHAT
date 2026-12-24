const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const { uploadsDir } = require('./config');

fs.mkdirSync(uploadsDir, { recursive: true });

const MIME_EXT_MAP = Object.freeze({
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
});

const INLINE_SAFE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.mp4', '.webm', '.mp3', '.m4a', '.ogg']);

function normalizeMime(mimetype) {
  return String(mimetype || '').split(';')[0].trim().toLowerCase();
}

function extensionForMime(mimetype) {
  return MIME_EXT_MAP[normalizeMime(mimetype)] || null;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, callback) => {
      const ext = extensionForMime(file.mimetype);
      if (!ext) return callback(new Error('نوع الملف غير مدعوم'));
      callback(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    if (extensionForMime(file.mimetype)) callback(null, true);
    else callback(new Error('نوع الملف غير مدعوم'));
  },
});

module.exports = {
  MIME_EXT_MAP,
  INLINE_SAFE_EXTS,
  normalizeMime,
  extensionForMime,
  upload,
};
