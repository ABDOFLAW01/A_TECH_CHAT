const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const sharp = require('sharp');
const { uploadsDir } = require('../config');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { canViewAllStages } = require('../education');
const { upload } = require('../upload');
const { isValidHexColor, now, safeUnlinkUpload, signUploadUrl } = require('../utils');

const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

function decorateStatus(row) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    userAvatarUrl: signUploadUrl(row.user_avatar_url),
    text: row.text || '',
    mediaUrl: signUploadUrl(row.media_url),
    mediaType: row.media_type || null,
    backgroundColor: row.background_color || '#075e54',
    viewsCount: Number(row.views_count || 0),
    viewedByMe: Boolean(row.viewed_by_me),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

const router = express.Router();

router.get('/api/statuses', authMiddleware, async (req, res) => {
  const currentTime = now();
  const rows = await all(
    `SELECT s.*, u.name AS user_name, u.avatar_url AS user_avatar_url,
       (SELECT COUNT(*) FROM status_views sv WHERE sv.status_id=s.id) AS views_count,
       EXISTS(SELECT 1 FROM status_views sv WHERE sv.status_id=s.id AND sv.viewer_id=?) AS viewed_by_me
     FROM statuses s
     JOIN users u ON u.id=s.user_id
     WHERE s.expires_at > ? AND u.is_active=1
       AND (?=1 OR (u.account_type='teacher' AND u.teacher_approval_status='approved'
         AND u.role='teacher') OR (u.account_type='student' AND u.education_stage=?))
     ORDER BY s.id DESC LIMIT 200`,
    [req.userId, currentTime, canViewAllStages(req.currentUser) ? 1 : 0, req.currentUser.education_stage || ''],
  );
  res.json({ statuses: rows.map(decorateStatus) });
});

router.post('/api/statuses', authMiddleware, upload.single('media'), async (req, res) => {
  const text = String(req.body.text || '').trim();
  const rawColor = String(req.body.backgroundColor || '#075e54').trim();
  const backgroundColor = isValidHexColor(rawColor) ? rawColor : '#075e54';
  const file = req.file;

  if (!text && !file) {
    return res.status(400).json({ error: 'اكتب نصًا أو أرفق صورة/فيديو للحالة' });
  }
  if (text.length > 500) {
    if (file) fs.unlink(file.path, () => {});
    return res.status(400).json({ error: 'نص الحالة لا يتجاوز 500 حرف' });
  }

  let mediaUrl = null;
  let mediaType = null;
  if (file) {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) {
      fs.unlink(file.path, () => {});
      return res.status(400).json({ error: 'الحالة تدعم الصور أو الفيديو فقط' });
    }
    if (file.mimetype.startsWith('image/')) {
      const optimizedName = `status-${req.userId}-${crypto.randomUUID()}.jpg`;
      const optimizedPath = path.join(uploadsDir, optimizedName);
      try {
        await sharp(file.path)
          .rotate()
          .resize({ width: 1280, height: 1920, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toFile(optimizedPath);
        fs.unlink(file.path, () => {});
        mediaUrl = `/uploads/${optimizedName}`;
        mediaType = 'image/jpeg';
      } catch (_error) {
        if (fs.existsSync(optimizedPath)) fs.unlinkSync(optimizedPath);
        fs.unlink(file.path, () => {});
        return res.status(400).json({ error: 'تعذر معالجة صورة الحالة' });
      }
    } else {
      mediaUrl = `/uploads/${path.basename(file.path)}`;
      mediaType = file.mimetype;
    }
  }

  const createdAt = now();
  const expiresAt = new Date(Date.now() + STATUS_TTL_MS).toISOString();
  const result = await run(
    `INSERT INTO statuses(user_id,text,media_url,media_type,background_color,expires_at,created_at)
     VALUES(?,?,?,?,?,?,?)`,
    [req.userId, text, mediaUrl, mediaType, backgroundColor, expiresAt, createdAt],
  );
  const created = await get(
    `SELECT s.*, u.name AS user_name, u.avatar_url AS user_avatar_url,
       0 AS views_count, 0 AS viewed_by_me
     FROM statuses s JOIN users u ON u.id=s.user_id WHERE s.id=?`,
    [result.id],
  );
  res.status(201).json({ status: decorateStatus(created) });
});

router.post('/api/statuses/:statusId/view', authMiddleware, async (req, res) => {
  const statusId = Number(req.params.statusId);
  const status = await get('SELECT id,user_id FROM statuses WHERE id=? AND expires_at>?', [statusId, now()]);
  if (!status) return res.status(404).json({ error: 'الحالة غير موجودة أو منتهية' });
  if (status.user_id !== req.userId) {
    const owner = await get('SELECT * FROM users WHERE id=?', [status.user_id]);
    if (!canViewAllStages(req.currentUser) &&
        !(owner?.account_type === 'teacher' && owner.teacher_approval_status === 'approved' &&
          owner.role === 'teacher') &&
        !(owner?.account_type === 'student' &&
          owner.education_stage === req.currentUser.education_stage)) {
      return res.status(404).json({ error: 'الحالة غير موجودة أو غير متاحة لمرحلتك' });
    }
  }
  if (status.user_id !== req.userId) {
    await run(
      'INSERT OR IGNORE INTO status_views(status_id,viewer_id,viewed_at) VALUES(?,?,?)',
      [statusId, req.userId, now()],
    );
  }
  const views = await get('SELECT COUNT(*) AS count FROM status_views WHERE status_id=?', [statusId]);
  res.json({ ok: true, viewsCount: views.count });
});

router.delete('/api/statuses/:statusId', authMiddleware, async (req, res) => {
  const statusId = Number(req.params.statusId);
  const status = await get('SELECT * FROM statuses WHERE id=?', [statusId]);
  if (!status) return res.status(404).json({ error: 'الحالة غير موجودة' });
  if (status.user_id !== req.userId) {
    return res.status(403).json({ error: 'يمكنك حذف حالاتك فقط من صفحة الحالات' });
  }
  await run('DELETE FROM statuses WHERE id=?', [statusId]);
  if (status.media_url) safeUnlinkUpload(status.media_url);
  res.json({ ok: true });
});

module.exports = router;
