const express = require('express');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { canAccessChat, canChatWithUsers } = require('../education');
const { now } = require('../utils');

const router = express.Router();

// Register a device public key ONLY. Private / identity keys are strictly rejected.
router.post('/api/devices/register', authMiddleware, async (req, res) => {
  const publicKey = String(req.body.publicKey || '').trim();
  const deviceName = String(req.body.deviceName || 'Device').trim().slice(0, 80);
  if (req.body.identityKey || req.body.privateKey) {
    return res.status(400).json({ error: 'لا يُسمح بإرسال المفتاح الخاص أو identityKey للسيرفر' });
  }
  if (!publicKey || publicKey.length > 512) {
    return res.status(400).json({ error: 'المفتاح العام للجهاز مطلوب وغير صالح' });
  }
  const result = await run(
    'INSERT INTO devices(user_id,device_name,public_key,identity_key,created_at) VALUES(?,?,?,NULL,?)',
    [req.userId, deviceName, publicKey, now()],
  );
  res.status(201).json({ deviceId: result.id });
});

// Return only public keys for a user's devices — never private/identity keys.
router.get('/api/devices/:userId', authMiddleware, async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: 'معرّف المستخدم غير صالح' });
  }
  const target = await get('SELECT * FROM users WHERE id=? AND is_active=1', [userId]);
  if (!target || (!canChatWithUsers(req.currentUser, target) &&
      !canChatWithUsers(target, req.currentUser))) {
    return res.status(404).json({ error: 'المستخدم غير موجود أو غير متاح لمرحلتك' });
  }
  const devices = await all(
    'SELECT id,device_name,public_key,created_at FROM devices WHERE user_id=?',
    [userId],
  );
  res.json({ devices });
});

router.post('/api/messages/queue', authMiddleware, async (req, res) => {
  const recipientId = Number(req.body.recipientId);
  const chatId = Number(req.body.chatId);
  const encryptedPayload = String(req.body.encryptedPayload || '').trim();
  const nonce = String(req.body.nonce || '').trim();
  if (!Number.isSafeInteger(recipientId) || recipientId <= 0 ||
      !Number.isSafeInteger(chatId) || chatId <= 0 ||
      !encryptedPayload || encryptedPayload.length > 32768) {
    return res.status(400).json({ error: 'بيانات الرسالة المشفرة غير مكتملة أو غير صالحة' });
  }
  if (recipientId === req.userId) {
    return res.status(400).json({ error: 'لا يمكنك إرسال رسالة لنفسك عبر الطابور' });
  }
  const senderMember = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [chatId, req.userId],
  );
  const recipientMember = await get(
    'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
    [chatId, recipientId],
  );
  if (!senderMember || !recipientMember) {
    return res.status(403).json({ error: 'المرسل والمستلم يجب أن يكونا عضوين في المحادثة' });
  }
  const recipient = await get('SELECT * FROM users WHERE id=? AND is_active=1', [recipientId]);
  if (!recipient || !canChatWithUsers(req.currentUser, recipient) ||
      !canChatWithUsers(recipient, req.currentUser) ||
      !(await canAccessChat(req.currentUser, chatId)) ||
      !(await canAccessChat(recipient, chatId))) {
    return res.status(403).json({ error: 'المحادثة غير متاحة لمرحلتك التعليمية' });
  }
  const result = await run(
    'INSERT INTO message_queue(recipient_id,chat_id,encrypted_payload,nonce,status,created_at) VALUES(?,?,?,?,?,?)',
    [recipientId, chatId, encryptedPayload, nonce || null, 'pending', now()],
  );
  res.status(201).json({ queueId: result.id, status: 'pending' });
});

router.get('/api/messages/queue', authMiddleware, async (req, res) => {
  const queued = await all(
    `SELECT * FROM message_queue
     WHERE recipient_id=? AND status='pending'
     ORDER BY id ASC`,
    [req.userId],
  );
  const visible = await Promise.all(queued.map(async (message) =>
    (await canAccessChat(req.currentUser, message.chat_id)) ? message : null));
  res.json({ messages: visible.filter(Boolean) });
});

router.post('/api/messages/queue/:queueId/delivered', authMiddleware, async (req, res) => {
  const message = await get(
    'SELECT chat_id FROM message_queue WHERE id=? AND recipient_id=?',
    [Number(req.params.queueId), req.userId],
  );
  if (message && !(await canAccessChat(req.currentUser, message.chat_id))) {
    return res.status(403).json({ error: 'الرسالة غير متاحة لمرحلتك التعليمية' });
  }
  await run(
    "UPDATE message_queue SET status='delivered' WHERE id=? AND recipient_id=?",
    [Number(req.params.queueId), req.userId],
  );
  res.json({ ok: true });
});

module.exports = router;
