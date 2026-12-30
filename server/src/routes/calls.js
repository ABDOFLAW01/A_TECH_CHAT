const express = require('express');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const {
  stunUrls, turnUrls, turnSharedSecret, turnCredentialTtlSeconds,
} = require('../config');
const { buildIceServers } = require('../call-ice');
const { now, signUploadUrl } = require('../utils');
const { canAccessChat } = require('../education');

const CALL_STATUSES = new Set(['answered', 'missed', 'declined', 'cancelled', 'ended']);

function createCallsRouter({ io }) {
  const router = express.Router();

  router.get('/api/calls', authMiddleware, async (req, res) => {
    const rows = await all(
      `SELECT cl.*, c.type AS chat_type, c.name AS chat_name,
         caller.name AS caller_name, caller.avatar_url AS caller_avatar_url,
         peer.id AS peer_id, peer.name AS peer_name, peer.avatar_url AS peer_avatar_url
       FROM calls cl
       JOIN chats c ON c.id=cl.chat_id
       JOIN chat_members mine ON mine.chat_id=cl.chat_id AND mine.user_id=?
       JOIN users caller ON caller.id=cl.caller_id
       LEFT JOIN chat_members pm ON pm.chat_id=cl.chat_id AND c.type='direct' AND pm.user_id!=?
       LEFT JOIN users peer ON peer.id=pm.user_id
       ORDER BY cl.id DESC LIMIT 100`,
      [req.userId, req.userId],
    );
    const visibleRows = await Promise.all(rows.map(async (row) =>
      (await canAccessChat(req.currentUser, row.chat_id)) ? row : null));
    res.json({
      calls: visibleRows.filter(Boolean).map((row) => ({
        id: row.id,
        chatId: row.chat_id,
        chatType: row.chat_type,
        chatName: row.chat_name || row.peer_name || 'محادثة',
        peerAvatarUrl: signUploadUrl(row.peer_avatar_url || row.caller_avatar_url),
        callerId: row.caller_id,
        callerName: row.caller_name,
        direction: row.caller_id === req.userId ? 'outgoing' : 'incoming',
        type: row.type,
        status: row.status,
        durationSeconds: Number(row.duration_seconds || 0),
        startedAt: row.started_at,
        endedAt: row.ended_at,
      })),
    });
  });

  router.get('/api/calls/ice-config', authMiddleware, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      iceServers: buildIceServers({
        stunUrls,
        turnUrls,
        turnSharedSecret,
        turnCredentialTtlSeconds,
        userId: req.userId,
      }),
    });
  });

  router.post('/api/calls', authMiddleware, async (req, res) => {
    const chatId = Number(req.body.chatId);
    const type = String(req.body.type || 'audio');
    if (!Number.isSafeInteger(chatId) || chatId <= 0 || !['audio', 'video'].includes(type)) {
      return res.status(400).json({ error: 'بيانات المكالمة غير صالحة' });
    }
    const chat = await get('SELECT type FROM chats WHERE id=?', [chatId]);
    if (!chat) return res.status(404).json({ error: 'المحادثة غير موجودة' });
    if (chat.type !== 'direct') {
      return res.status(400).json({ error: 'المكالمات الصوتية والمرئية تدعم المحادثات الفردية فقط حاليًا' });
    }
    const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    if (!(await canAccessChat(req.currentUser, chatId))) {
      return res.status(403).json({ error: 'هذه المحادثة غير متاحة لمرحلتك التعليمية' });
    }
    const existing = await get(
      "SELECT id FROM calls WHERE chat_id=? AND status IN ('ringing','answered') ORDER BY id DESC LIMIT 1",
      [chatId],
    );
    if (existing) return res.status(409).json({ error: 'هناك مكالمة نشطة بالفعل في هذه المحادثة' });

    const startedAt = now();
    const result = await run(
      `INSERT INTO calls(chat_id,caller_id,type,status,duration_seconds,started_at)
       VALUES(?,?,?,'ringing',0,?)`,
      [chatId, req.userId, type, startedAt],
    );
    const payload = {
      id: result.id,
      chatId,
      callerId: req.userId,
      callerName: req.currentUser.name,
      type,
      status: 'ringing',
      durationSeconds: 0,
      startedAt,
      endedAt: null,
    };
    const recipients = await all(
      'SELECT user_id FROM chat_members WHERE chat_id=? AND user_id!=?',
      [chatId, req.userId],
    );
    for (const recipient of recipients) {
      io.to(String(recipient.user_id)).emit('call_started', payload);
    }
    res.status(201).json({ call: payload });
  });

  router.patch('/api/calls/:callId', authMiddleware, async (req, res) => {
    const callId = Number(req.params.callId);
    const status = String(req.body.status || '');
    if (!CALL_STATUSES.has(status)) {
      return res.status(400).json({ error: 'حالة المكالمة غير صالحة' });
    }
    const call = await get('SELECT * FROM calls WHERE id=?', [callId]);
    if (!call) return res.status(404).json({ error: 'المكالمة غير موجودة' });
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [call.chat_id, req.userId],
    );
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المكالمة' });
    if (!(await canAccessChat(req.currentUser, call.chat_id))) {
      return res.status(403).json({ error: 'هذه المكالمة غير متاحة لمرحلتك التعليمية' });
    }

    if (['ended', 'missed', 'declined', 'cancelled'].includes(call.status)) {
      return res.json({
        call: {
          id: call.id,
          chatId: call.chat_id,
          callerId: call.caller_id,
          status: call.status,
          endedAt: call.ended_at,
          durationSeconds: Number(call.duration_seconds || 0),
        },
      });
    }
    if (status === 'answered' && call.status !== 'ringing') {
      return res.status(409).json({ error: 'المكالمة لم تعد متاحة للرد' });
    }
    if (status === 'answered' && call.caller_id === req.userId) {
      return res.status(403).json({ error: 'المتصل لا يمكنه الرد على مكالمته' });
    }
    if (['missed', 'declined', 'cancelled'].includes(status) && call.status !== 'ringing') {
      return res.status(409).json({ error: 'لا يمكن إنهاء المكالمة بهذه الحالة الآن' });
    }
    if (status === 'ended' && call.status !== 'answered') {
      return res.status(409).json({ error: 'لا يمكن إنهاء مكالمة لم يتم الرد عليها' });
    }
    if (status === 'cancelled' && call.caller_id !== req.userId) {
      return res.status(403).json({ error: 'يمكن لمتصل المكالمة إلغاءها فقط قبل الرد' });
    }
    if (status === 'declined' && call.caller_id === req.userId) {
      return res.status(403).json({ error: 'المتصل لا يمكنه رفض مكالمته' });
    }
    if (status === 'missed' && call.caller_id !== req.userId) {
      return res.status(403).json({ error: 'المتصل فقط يمكنه إنهاء المكالمة كفائتة' });
    }

    const isFinished = ['missed', 'declined', 'cancelled', 'ended'].includes(status);
    const endedAt = isFinished ? now() : call.ended_at;
    const rawDuration = Number(req.body.durationSeconds);
    const durationSeconds = Number.isFinite(rawDuration) && rawDuration >= 0
      ? Math.min(Math.floor(rawDuration), 86400)
      : call.duration_seconds || 0;

    await run(
      'UPDATE calls SET status=?,ended_at=?,duration_seconds=? WHERE id=?',
      [status, endedAt, durationSeconds, callId],
    );
    const updated = {
      id: callId,
      chatId: call.chat_id,
      callerId: call.caller_id,
      status,
      endedAt,
      durationSeconds,
    };
    io.to(`chat:${call.chat_id}`).emit('call_updated', updated);
    const participants = await all('SELECT user_id FROM chat_members WHERE chat_id=?', [call.chat_id]);
    for (const participant of participants) {
      io.to(String(participant.user_id)).emit('call_updated', updated);
    }
    res.json({ call: updated });
  });

  return router;
}

module.exports = createCallsRouter;
