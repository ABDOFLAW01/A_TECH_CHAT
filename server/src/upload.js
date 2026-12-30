const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const {
  uploadsDir, maxImageBytes, maxVideoBytes, maxDocBytes,
} = require('./config');

fs.mkdirSync(uploadsDir, { recursive: true });

const MIME_EXT_MAP = Object.freeze({
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/json': '.json',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/mpeg': '.mpeg',
  'video/x-msvideo': '.avi',
  'video/x-matroska': '.mkv',
  'video/x-flv': '.flv',
  'video/x-ms-wmv': '.wmv',
  'video/3gpp': '.3gp',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/aac': '.aac',
  'audio/flac': '.flac',
});

const INLINE_SAFE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.mp4', '.webm', '.mp3', '.m4a', '.ogg']);
const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
const MAX_RESOURCE_FILE_SIZE = 1024 * 1024 * 1024;
const MAX_TUTOR_FILE_SIZE = Math.max(maxImageBytes, maxVideoBytes, maxDocBytes);

function normalizeMime(mimetype) {
  return String(mimetype || '').split(';')[0].trim().toLowerCase();
}

function extensionForMime(mimetype) {
  return MIME_EXT_MAP[normalizeMime(mimetype)] || null;
}

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, callback) => {
    const ext = extensionForMime(file.mimetype);
    if (!ext) return callback(new Error('نوع الملف غير مدعوم'));
    callback(null, `${crypto.randomUUID()}${ext}`);
  },
});

function createUploader(fileSize) {
  return multer({
    storage,
    limits: { fileSize, files: 2 },
    fileFilter: (_req, file, callback) => {
      if (extensionForMime(file.mimetype)) callback(null, true);
      else callback(new Error('نوع الملف غير مدعوم'));
    },
  });
}

const upload = createUploader(MAX_UPLOAD_SIZE);
const largeUpload = createUploader(MAX_TUTOR_FILE_SIZE);
const resourceUpload = createUploader(MAX_RESOURCE_FILE_SIZE);
const tutorUpload = largeUpload;

function maxUploadBytesForMime(mimetype) {
  const mime = normalizeMime(mimetype);
  if (mime.startsWith('image/')) return maxImageBytes;
  if (mime.startsWith('video/')) return maxVideoBytes;
  return maxDocBytes;
}

module.exports = {
  MIME_EXT_MAP,
  INLINE_SAFE_EXTS,
  MAX_UPLOAD_SIZE,
  MAX_RESOURCE_FILE_SIZE,
  MAX_TUTOR_FILE_SIZE,
  maxUploadBytesForMime,
  normalizeMime,
  extensionForMime,
  upload,
  largeUpload,
  resourceUpload,
  tutorUpload,
};
