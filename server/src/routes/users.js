const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const { uploadsDir } = require('../config');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { upload } = require('../upload');
const { isValidHexColor, now, publicUser, safeUnlinkUpload } = require('../utils');

const router = express.Router();

router.get('/api/users/me', authMiddleware, async (req, res) => {
  res.json({ user: publicUser(req.currentUser) });
});

router.patch('/api/users/me', authMiddleware, async (req, res) => {
  const name = req.body.name === undefined ? req.currentUser.name : String(req.body.name).trim();
  const about = req.body.about === undefined ? req.currentUser.about : String(req.body.about).trim();
  const theme = req.body.theme === undefined ? req.currentUser.theme : String(req.body.theme);
  const language = req.body.language === undefined ? req.currentUser.language || 'ar' : String(req.body.language);
  const accentColor = req.body.accentColor === undefined
    ? req.currentUser.accent_color
    : String(req.body.accentColor);
  if (name.length < 2 || name.length > 50) {
    return res.status(400).json({ error: 'الاسم يجب أن يكون بين حرفين و50 حرفًا' });
  }
  if (about.length > 160) return res.status(400).json({ error: 'النبذة لا تتجاوز 160 حرفًا' });
  if (!['light', 'dark'].includes(theme)) {
    return res.status(400).json({ error: 'اختيار المظهر غير صالح' });
  }
  if (!['ar', 'en'].includes(language)) {
    return res.status(400).json({ error: 'اختيار اللغة غير صالح' });
  }
  if (!isValidHexColor(accentColor)) {
    return res.status(400).json({ error: 'لون الواجهة غير صالح' });
  }
  await run(
    'UPDATE users SET name=?,about=?,theme=?,language=?,accent_color=? WHERE id=?',
    [name, about, theme, language, accentColor, req.userId],
  );
  const updated = await get('SELECT * FROM users WHERE id=?', [req.userId]);
  res.json({ user: publicUser(updated) });
});

router.post('/api/users/me/profile', authMiddleware, upload.fields([
  { name: 'avatar', maxCount: 1 },
  { name: 'cover', maxCount: 1 },
]), async (req, res) => {
  const name = String(req.body.name ?? req.currentUser.name).trim();
  const about = String(req.body.about ?? req.currentUser.about).trim();
  const location = String(req.body.location ?? req.currentUser.location ?? '').trim();
  const theme = String(req.body.theme ?? req.currentUser.theme);
  const accentColor = String(req.body.accentColor ?? req.currentUser.accent_color);
  const files = req.files || {};
  const avatarFile = files.avatar?.[0];
  const coverFile = files.cover?.[0];
  const temporaryFiles = [avatarFile, coverFile].filter(Boolean).map((file) => file.path);
  const cleanupTemporaryFiles = () => {
    for (const filePath of temporaryFiles) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  };
  if (name.length < 2 || name.length > 50) {
    cleanupTemporaryFiles();
    return res.status(400).json({ error: 'الاسم يجب أن يكون بين حرفين و50 حرفًا' });
  }
  if (about.length > 160 || location.length > 120) {
    cleanupTemporaryFiles();
    return res.status(400).json({ error: 'النبذة أو الموقع يتجاوز الحد المسموح' });
  }
  if (!['light', 'dark'].includes(theme) || !isValidHexColor(accentColor)) {
    cleanupTemporaryFiles();
    return res.status(400).json({ error: 'إعدادات المظهر غير صالحة' });
  }

  const createdFiles = [];
  let savedToDatabase = false;
  const saveImage = async (file, prefix, width, height, fit) => {
    if (!file) return null;
    if (!file.mimetype.startsWith('image/')) {
      const error = new Error('ارفع صورة PNG أو JPEG أو WebP للغلاف والصورة الشخصية');
      error.status = 400;
      throw error;
    }
    const filename = `${prefix}-${req.userId}-${crypto.randomUUID()}.jpg`;
    const destination = path.join(uploadsDir, filename);
    await sharp(file.path)
      .rotate()
      .resize(width, height, { fit, position: 'attention', withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toFile(destination);
    createdFiles.push(destination);
    return `/uploads/${filename}`;
  };

  try {
    const avatarUrl = await saveImage(avatarFile, 'avatar', 512, 512, 'cover');
    const coverUrl = await saveImage(coverFile, 'cover', 1600, 640, 'cover');
    const previousAvatar = req.currentUser.avatar_url;
    const previousCover = req.currentUser.cover_url;
    await run(
      `UPDATE users SET name=?,about=?,location=?,theme=?,accent_color=?,
       avatar_url=?,cover_url=? WHERE id=?`,
      [
        name, about, location, theme, accentColor,
        avatarUrl || previousAvatar || null,
        coverUrl || previousCover || null,
        req.userId,
      ],
    );
    savedToDatabase = true;
    if (avatarUrl && previousAvatar) safeUnlinkUpload(previousAvatar);
    if (coverUrl && previousCover) safeUnlinkUpload(previousCover);
    const updated = await get('SELECT * FROM users WHERE id=?', [req.userId]);
    res.json({ user: publicUser(updated) });
  } catch (error) {
    if (!savedToDatabase) {
      for (const filePath of createdFiles) {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    }
    if (!error.status) error.status = 400;
    throw error;
  } finally {
    cleanupTemporaryFiles();
  }
});

router.post('/api/users/me/avatar', authMiddleware, upload.single('file'), async (req, res) => {
  if (!req.file || !req.file.mimetype.startsWith('image/')) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'ارفع صورة PNG أو JPEG أو WebP' });
  }
  const filename = `avatar-${req.userId}-${crypto.randomUUID()}.jpg`;
  const destination = path.join(uploadsDir, filename);
  try {
    await sharp(req.file.path)
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toFile(destination);
    fs.unlink(req.file.path, () => {});
    const previousAvatar = req.currentUser.avatar_url;
    await run('UPDATE users SET avatar_url=? WHERE id=?', [`/uploads/${filename}`, req.userId]);
    if (previousAvatar) safeUnlinkUpload(previousAvatar);
    const updated = await get('SELECT * FROM users WHERE id=?', [req.userId]);
    res.json({ user: publicUser(updated) });
  } catch (_error) {
    fs.unlink(destination, () => {});
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: 'تعذر معالجة الصورة' });
  }
});

router.patch('/api/users/me/password', authMiddleware, async (req, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  if (!(await bcrypt.compare(currentPassword, req.currentUser.password_hash))) {
    return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  }
  if (newPassword.length < 10) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف' });
  }
  await run('UPDATE users SET password_hash=? WHERE id=?', [
    await bcrypt.hash(newPassword, 12),
    req.userId,
  ]);
  res.json({ ok: true });
});

router.patch('/api/users/me/status', authMiddleware, async (req, res) => {
  const isOnline = req.body.isOnline === true;
  await run(
    'UPDATE users SET is_online = ?, last_seen = ? WHERE id = ?',
    [isOnline ? 1 : 0, now(), req.userId],
  );
  const user = await get('SELECT * FROM users WHERE id = ?', [req.userId]);
  res.json({ user: publicUser(user) });
});

router.get('/api/users', authMiddleware, async (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const users = await all(
    'SELECT * FROM users WHERE id != ? AND is_active=1 AND (name LIKE ? OR email LIKE ?) ORDER BY name LIMIT 100',
    [req.userId, search, search],
  );
  res.json({ users: users.map(publicUser) });
});

module.exports = router;
