const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  maxUploadBytesForMime, extensionForMime,
} = require('../upload');
const { uploadsDir } = require('../config');
const { get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { canAccessChat, isApprovedTeacher } = require('../education');
const { now } = require('../utils');

const CHUNK_SIZE = 8 * 1024 * 1024;
const stagingDir = path.resolve(uploadsDir, '.staging');
const initLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const activeWrites = new Set();

fs.mkdirSync(stagingDir, { recursive: true });

function isWithin(directory, candidate) {
  const relative = path.relative(directory, candidate);
  return Boolean(relative) && !relative.startsWith(`..${path.sep}`) &&
    relative !== '..' && !path.isAbsolute(relative);
}

function safeStagingPath(uploadId) {
  const candidate = path.resolve(stagingDir, `${uploadId}.part`);
  if (!isWithin(stagingDir, candidate)) throw new Error('مسار الرفع غير صالح');
  return candidate;
}

function safeStoredPath(relativePath) {
  const filename = path.basename(String(relativePath || ''));
  if (!filename || filename !== String(relativePath).replace(/^\/uploads\//, '')) {
    throw new Error('مسار الملف غير صالح');
  }
  const candidate = path.resolve(uploadsDir, filename);
  if (!isWithin(uploadsDir, candidate)) throw new Error('مسار الملف غير صالح');
  return candidate;
}

async function getOwnedUpload(uploadId, user) {
  const row = await get('SELECT * FROM attachments WHERE id=? AND user_id=?', [uploadId, user.id]);
  if (!row) return null;
  if (user.account_type === 'student' && row.education_stage !== user.education_stage) return null;
  return row;
}

function createUploadsRouter() {
  const router = express.Router();

  router.post('/api/uploads/init', authMiddleware, initLimiter, async (req, res) => {
    const purpose = String(req.body.purpose || '');
    const fileName = path.basename(String(req.body.fileName || '').trim()).slice(0, 255);
    const mimeType = String(req.body.mimeType || '').split(';')[0].trim().toLowerCase();
    const fileSize = Number(req.body.fileSize);
    const messageId = String(req.body.messageId || '').slice(0, 100);
    const chatId = purpose === 'chat' ? Number(req.body.chatId) : null;
    const communityId = ['community_question', 'community_post'].includes(purpose)
      ? Number(req.body.communityId) : null;
    const extension = extensionForMime(mimeType);

    if (!['chat', 'tutor', 'teacher_post', 'community_question', 'community_post'].includes(purpose) || !fileName ||
        /[\u0000-\u001f]/.test(fileName) || !extension ||
        !Number.isSafeInteger(fileSize) || fileSize <= 0 ||
        fileSize > maxUploadBytesForMime(mimeType)) {
      return res.status(400).json({ error: 'بيانات الملف غير صالحة أو تجاوز الحد المسموح لنوعه' });
    }
    if (purpose !== 'chat' && !messageId) {
      return res.status(400).json({ error: 'معرّف الرسالة مطلوب' });
    }
    if (purpose === 'teacher_post' && !isApprovedTeacher(req.currentUser)) {
      return res.status(403).json({ error: 'رفع المحاضرات متاح للمعلمين المعتمدين فقط' });
    }
    if (purpose === 'community_post') {
      if (!Number.isSafeInteger(communityId) || communityId <= 0 ||
          !isApprovedTeacher(req.currentUser)) {
        return res.status(400).json({ error: 'بيانات غرفة المدرس أو نوع الحساب غير صالحة' });
      }
      const community = await get(
        'SELECT id FROM communities WHERE id=? AND owner_teacher_id=? AND type=?',
        [communityId, req.userId, 'teacher_room'],
      );
      if (!community) return res.status(403).json({ error: 'رفع الملفات متاح لمالك غرفة المدرس فقط' });
    }
    if (purpose === 'community_question') {
      if (!Number.isSafeInteger(communityId) || communityId <= 0 ||
          req.currentUser.account_type !== 'student') {
        return res.status(400).json({ error: 'المجتمع أو نوع الحساب غير صالح' });
      }
      const membership = await get(
        `SELECT 1 FROM community_members
         WHERE community_id=? AND user_id=? AND status='active'`,
        [communityId, req.userId],
      );
      if (!membership) return res.status(403).json({ error: 'يجب أن تكون عضوًا نشطًا في المجتمع لإرفاق ملف' });
    }
    if (purpose === 'chat') {
      if (!Number.isSafeInteger(chatId) || chatId <= 0) {
        return res.status(400).json({ error: 'معرّف المحادثة غير صالح' });
      }
      const membership = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [chatId, req.userId],
      );
      if (!membership || !(await canAccessChat(req.currentUser, chatId))) {
        return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
      }
    }

    const uploadId = crypto.randomUUID();
    const storagePath = safeStagingPath(uploadId);
    const timestamp = now();
    await fs.promises.writeFile(storagePath, Buffer.alloc(0), { flag: 'wx' });
    try {
      await run(
        `INSERT INTO attachments(
          id,user_id,education_stage,message_id,chat_id,community_id,purpose,file_name,mime_type,file_size,
          uploaded_bytes,storage_path,status,created_at,updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,0,?,'uploading',?,?)`,
        [
          uploadId,
          req.userId,
          req.currentUser.education_stage || '',
          messageId || null,
          chatId,
          communityId,
          purpose,
          fileName,
          mimeType,
          fileSize,
          `/uploads/.staging/${uploadId}.part`,
          timestamp,
          timestamp,
        ],
      );
    } catch (error) {
      await fs.promises.unlink(storagePath).catch(() => {});
      throw error;
    }
    res.status(201).json({ uploadId, chunkSize: CHUNK_SIZE, uploadedBytes: 0 });
  });

  router.get('/api/uploads/:uploadId', authMiddleware, async (req, res) => {
    const row = await getOwnedUpload(req.params.uploadId, req.currentUser);
    if (!row || row.status === 'aborted' || row.status === 'processed') {
      return res.status(404).json({ error: 'جلسة رفع الملف غير موجودة' });
    }
    res.json({
      uploadId: row.id,
      uploadedBytes: row.uploaded_bytes,
      fileSize: row.file_size,
      status: row.status,
      chunkSize: CHUNK_SIZE,
    });
  });

  router.post(
    '/api/uploads/:uploadId/chunks/:chunkIndex',
    authMiddleware,
    express.raw({ type: 'application/octet-stream', limit: CHUNK_SIZE }),
    async (req, res) => {
      const row = await getOwnedUpload(req.params.uploadId, req.currentUser);
      if (!row || row.status !== 'uploading') {
        return res.status(404).json({ error: 'جلسة رفع الملف غير متاحة' });
      }
      if (activeWrites.has(row.id)) {
        return res.status(409).json({ error: 'الملف قيد الكتابة', expectedOffset: row.uploaded_bytes });
      }
      const match = String(req.headers['content-range'] || '')
        .match(/^bytes (\d+)-(\d+)\/(\d+)$/);
      const chunk = req.body;
      if (!match || !Buffer.isBuffer(chunk) || !chunk.length) {
        return res.status(400).json({ error: 'بيانات الجزء غير صالحة' });
      }
      const start = Number(match[1]);
      const end = Number(match[2]);
      const total = Number(match[3]);
      if (total !== row.file_size || start !== row.uploaded_bytes ||
          end - start + 1 !== chunk.length || chunk.length > CHUNK_SIZE ||
          end >= total || Number(req.params.chunkIndex) !== Math.floor(start / CHUNK_SIZE)) {
        return res.status(409).json({
          error: 'ترتيب أجزاء الملف غير متطابق',
          expectedOffset: row.uploaded_bytes,
        });
      }
      activeWrites.add(row.id);
      try {
        const storagePath = safeStagingPath(row.id);
        await fs.promises.appendFile(storagePath, chunk);
        const uploadedBytes = end + 1;
        const result = await run(
          `UPDATE attachments SET uploaded_bytes=?,updated_at=?
           WHERE id=? AND user_id=? AND status='uploading' AND uploaded_bytes=?`,
          [uploadedBytes, now(), row.id, req.userId, start],
        );
        if (!result.changes) {
          await fs.promises.truncate(storagePath, start);
          return res.status(409).json({
            error: 'تغير موضع رفع الملف؛ استعلم عن حالة الجلسة',
            expectedOffset: start,
          });
        }
        res.json({ uploadId: row.id, uploadedBytes });
      } finally {
        activeWrites.delete(row.id);
      }
    },
  );

  router.post('/api/uploads/:uploadId/complete', authMiddleware, async (req, res) => {
    const row = await getOwnedUpload(req.params.uploadId, req.currentUser);
    if (!row) return res.status(404).json({ error: 'جلسة رفع الملف غير موجودة' });
    if (row.status === 'ready') return res.json({ uploadId: row.id, status: row.status });
    if (row.status !== 'uploading' || row.uploaded_bytes !== row.file_size) {
      return res.status(409).json({
        error: 'لم يكتمل رفع الملف',
        uploadedBytes: row.uploaded_bytes,
        fileSize: row.file_size,
      });
    }
    const stagingPath = safeStagingPath(row.id);
    const extension = extensionForMime(row.mime_type);
    const filename = `${crypto.randomUUID()}${extension}`;
    const finalPath = path.resolve(uploadsDir, filename);
    if (!isWithin(uploadsDir, finalPath)) throw new Error('مسار الملف غير صالح');
    await fs.promises.rename(stagingPath, finalPath);
    const result = await run(
      `UPDATE attachments SET storage_path=?,status='ready',updated_at=?
       WHERE id=? AND user_id=? AND status='uploading' AND uploaded_bytes=file_size`,
      [`/uploads/${filename}`, now(), row.id, req.userId],
    );
    if (!result.changes) {
      await fs.promises.rename(finalPath, stagingPath).catch(() => {});
      return res.status(409).json({ error: 'تغيرت حالة جلسة الرفع' });
    }
    res.json({ uploadId: row.id, status: 'ready' });
  });

  router.post('/api/uploads/:uploadId/abort', authMiddleware, async (req, res) => {
    const row = await getOwnedUpload(req.params.uploadId, req.currentUser);
    if (!row) return res.status(404).json({ error: 'جلسة رفع الملف غير موجودة' });
    if (row.status === 'ready') {
      if (row.purpose === 'chat' && row.message_id) {
        return res.status(409).json({ error: 'لا يمكن إلغاء ملف مرتبط برسالة' });
      }
      if (row.purpose === 'teacher_post' && row.message_id) {
        return res.status(409).json({ error: 'لا يمكن إلغاء ملف مرتبط بمنشور محاضرة' });
      }
      if (row.purpose === 'community_question' && row.message_id) {
        return res.status(409).json({ error: 'لا يمكن إلغاء ملف مرتبط بسؤال منشور' });
      }
      if (row.storage_path) await fs.promises.unlink(safeStoredPath(row.storage_path)).catch(() => {});
    } else if (row.status === 'uploading') {
      await fs.promises.unlink(safeStagingPath(row.id)).catch(() => {});
    }
    await run(
      `UPDATE attachments SET storage_path=NULL,status='aborted',updated_at=?
       WHERE id=? AND user_id=?`,
      [now(), row.id, req.userId],
    );
    res.json({ ok: true });
  });

  return router;
}

module.exports = { CHUNK_SIZE, createUploadsRouter, safeStoredPath };
