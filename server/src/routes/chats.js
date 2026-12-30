const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const sharp = require('sharp');
const { maxMessageLength, uploadsDir } = require('../config');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { roleLevel } = require('../roles');
const { upload } = require('../upload');
const { canAccessChat, canChatWithUsers } = require('../education');
const {
  decorateChat, decorateMessage, now, safeUnlinkUpload, signUploadUrl,
} = require('../utils');

function createChatsRouter({ broadcastNewMessage, toggleMessageReaction, io }) {
  const router = express.Router();

  router.use('/api/chats/:chatId', authMiddleware, async (req, res, next) => {
    const chatId = Number(req.params.chatId);
    if (!Number.isSafeInteger(chatId) || chatId <= 0) return next();
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [chatId, req.userId],
    );
    if (member && !(await canAccessChat(req.currentUser, chatId))) {
      return res.status(403).json({ error: 'هذه المحادثة غير متاحة لمرحلتك التعليمية' });
    }
    next();
  });

  async function validateReplyTo(chatId, rawReplyTo) {
    if (!rawReplyTo) return { valid: true, value: null };
    const replyId = Number(rawReplyTo);
    if (!Number.isSafeInteger(replyId) || replyId <= 0) {
      return { valid: false, error: 'معرّف الرسالة المرجعية غير صالح' };
    }
    const target = await get('SELECT id FROM messages WHERE id=? AND chat_id=?', [replyId, chatId]);
    if (!target) {
      return { valid: false, error: 'الرسالة المردّ عليها غير موجودة في هذه المحادثة' };
    }
    return { valid: true, value: replyId };
  }

  router.post('/api/chats/direct', authMiddleware, async (req, res) => {
    const recipientId = Number(req.body.userId);
    if (!Number.isSafeInteger(recipientId) || recipientId <= 0 || recipientId === req.userId) {
      return res.status(400).json({ error: 'اختر مستخدمًا آخر لبدء المحادثة' });
    }
    const recipient = await get('SELECT * FROM users WHERE id = ?', [recipientId]);
    if (!recipient) return res.status(404).json({ error: 'المستخدم غير موجود' });
    if (!canChatWithUsers(req.currentUser, recipient) ||
        !canChatWithUsers(recipient, req.currentUser)) {
      return res.status(403).json({ error: 'المحادثة متاحة لزملاء مرحلتك والمعلمين المعتمدين فقط' });
    }

    const memberIds = [req.userId, recipientId].sort((left, right) => left - right);
    const directKey = `${memberIds[0]}:${memberIds[1]}`;
    let chat = await get(
      "SELECT * FROM chats WHERE type='direct' AND direct_key=?",
      [directKey],
    );
    if (chat) {
      const joinedAt = now();
      await run(
        `INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at)
         VALUES(?,?, 'member', ?),(?,?, 'member', ?)`,
        [chat.id, req.userId, joinedAt, chat.id, recipientId, joinedAt],
      );
      return res.json({ chat });
    }
    const createdAt = now();
    try {
      const result = await run(
        'INSERT INTO chats(type,name,created_by,created_at,direct_key) VALUES(?,?,?,?,?)',
        ['direct', null, req.userId, createdAt, directKey],
      );
      await run(
        'INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?),(?,?,?,?)',
        [result.id, req.userId, 'member', createdAt, result.id, recipientId, 'member', createdAt],
      );
      chat = await get('SELECT * FROM chats WHERE id=?', [result.id]);
      return res.status(201).json({ chat });
    } catch (error) {
      if (!error.message?.includes('UNIQUE constraint failed: chats.direct_key')) throw error;
      chat = await get("SELECT * FROM chats WHERE type='direct' AND direct_key=?", [directKey]);
      if (!chat) throw error;
      await run(
        `INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at)
         VALUES(?,?, 'member', ?),(?,?, 'member', ?)`,
        [chat.id, req.userId, createdAt, chat.id, recipientId, createdAt],
      );
      return res.json({ chat });
    }
  });

  router.post('/api/chats/group', authMiddleware, async (req, res) => {
    const name = String(req.body.name || '').trim();
    const rawMembers = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];
    const memberIds = [...new Set([req.userId, ...rawMembers.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)])];
    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'اسم المجموعة يجب أن يكون بين حرفين و80 حرفًا' });
    }
    const members = await all(
      `SELECT * FROM users WHERE id IN (${memberIds.map(() => '?').join(',')})`,
      memberIds,
    );
    if (members.length !== memberIds.length ||
        members.some((member) => !canChatWithUsers(req.currentUser, member) ||
          !canChatWithUsers(member, req.currentUser))) {
      return res.status(403).json({ error: 'تضم المجموعة طلابًا من مرحلة مختلفة أو حسابًا غير معتمد' });
    }
    const createdAt = now();
    const result = await run(
      'INSERT INTO chats(type,name,created_by,created_at) VALUES(?,?,?,?)',
      ['group', name, req.userId, createdAt],
    );
    for (const memberId of memberIds) {
      await run(
        'INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?)',
        [result.id, memberId, memberId === req.userId ? 'admin' : 'member', createdAt],
      );
    }
    res.status(201).json({ chat: await get('SELECT * FROM chats WHERE id = ?', [result.id]) });
  });

  router.get('/api/chats/:chatId/info', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const membership = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [chatId, req.userId],
    );
    if (!membership && (roleLevel(req.currentUser.role) < 1 || req.currentUser.role_frozen)) {
      return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    }
    const chat = await get('SELECT * FROM chats WHERE id=?', [chatId]);
    if (!chat) return res.status(404).json({ error: 'المحادثة غير موجودة' });
    const members = await all(
      `SELECT u.id,u.name,u.avatar_url,u.cover_url,u.about,u.location,u.email_verified,
         u.role,u.is_online,u.last_seen
       FROM chat_members cm JOIN users u ON u.id=cm.user_id
       WHERE cm.chat_id=? ORDER BY cm.joined_at`,
      [chatId],
    );
    res.json({
      chat,
      members: members.map((member) => ({
        id: member.id,
        name: member.name,
        avatarUrl: signUploadUrl(member.avatar_url),
        coverUrl: signUploadUrl(member.cover_url),
        about: member.about || '',
        location: member.location || '',
        emailVerified: Boolean(member.email_verified),
        role: member.role,
        isOnline: Boolean(member.is_online),
        lastSeen: member.last_seen,
      })),
    });
  });

  router.post('/api/chats/:chatId/favorite', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    const current = await get('SELECT favorite FROM chat_preferences WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    const favorite = req.body.favorite === undefined ? !Boolean(current?.favorite) : req.body.favorite === true;
    await run(
      `INSERT INTO chat_preferences(user_id,chat_id,favorite) VALUES(?,?,?)
       ON CONFLICT(user_id,chat_id) DO UPDATE SET favorite=excluded.favorite`,
      [req.userId, chatId, favorite ? 1 : 0],
    );
    res.json({ favorite });
  });

  router.post('/api/chats/:chatId/theme', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    const theme = String(req.body.theme || '');
    if (!['dark', 'teal', 'charcoal'].includes(theme)) {
      return res.status(400).json({ error: 'سمة المحادثة غير صالحة' });
    }
    await run(
      `INSERT INTO chat_preferences(user_id,chat_id,theme) VALUES(?,?,?)
       ON CONFLICT(user_id,chat_id) DO UPDATE SET theme=excluded.theme`,
      [req.userId, chatId, theme],
    );
    res.json({ theme });
  });

  router.delete('/api/chats/:chatId/messages', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    const clearedBefore = now();
    await run(
      `INSERT INTO chat_preferences(user_id,chat_id,cleared_before) VALUES(?,?,?)
       ON CONFLICT(user_id,chat_id) DO UPDATE SET cleared_before=excluded.cleared_before`,
      [req.userId, chatId, clearedBefore],
    );
    res.json({ ok: true, clearedBefore });
  });

  router.delete('/api/chats/:chatId', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const result = await run(
      'DELETE FROM chat_members WHERE chat_id=? AND user_id=?',
      [chatId, req.userId],
    );
    if (!result.changes) return res.status(404).json({ error: 'المحادثة غير موجودة في قائمتك' });
    res.json({ ok: true });
  });

  router.get('/api/chats', authMiddleware, async (req, res) => {
    const chats = await all(
      `SELECT DISTINCT c.*,
        (SELECT COALESCE(
            NULLIF(m.text,''),
            CASE
              WHEN m.file_type LIKE 'audio/%' THEN 'رسالة صوتية'
              WHEN m.file_type LIKE 'image/%' THEN 'صورة'
              WHEN m.file_type LIKE 'video/%' THEN 'فيديو'
              ELSE NULLIF(m.file_name,'')
            END,
            'مرفق'
          ) FROM messages m WHERE m.chat_id=c.id
          AND (pref.cleared_before IS NULL OR m.created_at>pref.cleared_before)
          ORDER BY m.id DESC LIMIT 1) AS last_message,
        (SELECT created_at FROM messages m WHERE m.chat_id=c.id
          AND (pref.cleared_before IS NULL OR m.created_at>pref.cleared_before)
          ORDER BY m.id DESC LIMIT 1) AS last_message_time,
        (SELECT COUNT(*) FROM chat_members cm WHERE cm.chat_id=c.id) AS member_count,
        (SELECT COUNT(*) FROM messages unread WHERE unread.chat_id=c.id
          AND unread.sender_id!=? AND unread.status!='seen' AND unread.is_deleted=0
          AND (pref.cleared_before IS NULL OR unread.created_at>pref.cleared_before)) AS unread_count,
        peer.id AS peer_id,
        peer.name AS peer_name,
        peer.avatar_url AS peer_avatar,
        peer.is_online AS peer_is_online,
        peer.last_seen AS peer_last_seen,
        COALESCE(pref.favorite,0) AS is_favorite,
        COALESCE(pref.theme,'dark') AS chat_theme,
        pref.cleared_before
       FROM chats c
       LEFT JOIN chat_members mine ON mine.chat_id=c.id AND mine.user_id=?
       LEFT JOIN chat_members peer_member ON peer_member.chat_id=c.id
         AND c.type='direct' AND peer_member.user_id!=?
         AND (SELECT COUNT(*) FROM chat_members participant WHERE participant.chat_id=c.id)=2
       LEFT JOIN users peer ON peer.id=peer_member.user_id
       LEFT JOIN chat_preferences pref ON pref.chat_id=c.id AND pref.user_id=?
       WHERE mine.user_id=?
       ORDER BY COALESCE(last_message_time,c.created_at) DESC`,
      [req.userId, req.userId, req.userId, req.userId, req.userId],
    );
    const visibleChats = await Promise.all(chats.map(async (chat) =>
      (await canAccessChat(req.currentUser, chat.id)) ? chat : null));
    res.json({ chats: visibleChats.filter(Boolean).map(decorateChat) });
  });

  router.get('/api/chats/:chatId/messages', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?',
      [chatId, req.userId],
    );
    if (!member && (roleLevel(req.currentUser.role) < 1 || req.currentUser.role_frozen)) {
      return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    }
    const preference = member
      ? await get('SELECT cleared_before FROM chat_preferences WHERE chat_id=? AND user_id=?', [chatId, req.userId])
      : null;
    const messages = await all(
      `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role
       FROM messages m JOIN users u ON u.id=m.sender_id
       WHERE m.chat_id=? AND (? IS NULL OR m.created_at>?) ORDER BY m.id ASC`,
      [chatId, preference?.cleared_before || null, preference?.cleared_before || null],
    );
    const reactions = await all(
      `SELECT r.message_id,r.user_id,r.emoji FROM message_reactions r
       JOIN messages m ON m.id=r.message_id WHERE m.chat_id=?`,
      [chatId],
    );
    const flags = member ? await all(
      `SELECT f.message_id,f.flag FROM user_message_flags f
       JOIN messages m ON m.id=f.message_id WHERE m.chat_id=? AND f.user_id=?`,
      [chatId, req.userId],
    ) : [];
    const reactionsByMessage = new Map();
    for (const reaction of reactions) {
      const list = reactionsByMessage.get(reaction.message_id) || [];
      list.push({ userId: reaction.user_id, emoji: reaction.emoji });
      reactionsByMessage.set(reaction.message_id, list);
    }
    const flagsByMessage = new Map();
    for (const flag of flags) {
      const values = flagsByMessage.get(flag.message_id) || [];
      values.push(flag.flag);
      flagsByMessage.set(flag.message_id, values);
    }
    res.json({
      messages: messages.map((message) => ({
        ...decorateMessage(message),
        reactions: reactionsByMessage.get(message.id) || [],
        pinned: flagsByMessage.get(message.id)?.includes('pin') || false,
        starred: flagsByMessage.get(message.id)?.includes('star') || false,
      })),
    });
  });

  router.post('/api/chats/:chatId/seen', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    if (!Number.isSafeInteger(chatId) || chatId <= 0) {
      return res.status(400).json({ error: 'معرّف المحادثة غير صالح' });
    }
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [chatId, req.userId],
    );
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    const preference = await get(
      'SELECT cleared_before FROM chat_preferences WHERE chat_id=? AND user_id=?',
      [chatId, req.userId],
    );
    const clearedBefore = preference?.cleared_before || null;

    const unreadMessages = await all(
      "SELECT id FROM messages WHERE chat_id=? AND sender_id!=? AND status!='seen' AND is_deleted=0 AND (? IS NULL OR created_at>?)",
      [chatId, req.userId, clearedBefore, clearedBefore],
    );
    if (unreadMessages.length) {
      const readAt = now();
      await run(
        "UPDATE messages SET status='seen',seen_at=COALESCE(seen_at,?) WHERE chat_id=? AND sender_id!=? AND status!='seen' AND is_deleted=0 AND (? IS NULL OR created_at>?)",
        [readAt, chatId, req.userId, clearedBefore, clearedBefore],
      );
      for (const message of unreadMessages) {
        io.to(`chat:${chatId}`).emit('message_seen', {
          chatId,
          messageId: message.id,
          userId: req.userId,
        });
      }
    }
    io.to(String(req.userId)).emit('chat_unread_count', { chatId, unreadCount: 0 });
    res.json({ ok: true, messageIds: unreadMessages.map((message) => message.id) });
  });

  router.delete('/api/messages/:messageId', authMiddleware, async (req, res) => {
    const messageId = Number(req.params.messageId);
    if (!Number.isSafeInteger(messageId) || messageId <= 0) {
      return res.status(400).json({ error: 'معرّف الرسالة غير صالح' });
    }
    const message = await get('SELECT * FROM messages WHERE id=?', [messageId]);
    if (!message) return res.status(404).json({ error: 'الرسالة غير موجودة' });
    if (message.sender_id !== req.userId) {
      return res.status(403).json({ error: 'يمكنك حذف رسائلك فقط' });
    }
    if (message.is_deleted) return res.status(409).json({ error: 'الرسالة محذوفة بالفعل' });
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [message.chat_id, req.userId],
    );
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    if (!(await canAccessChat(req.currentUser, message.chat_id))) {
      return res.status(403).json({ error: 'هذه المحادثة غير متاحة لمرحلتك التعليمية' });
    }

    const update = await run(
      "UPDATE messages SET text='تم حذف هذه الرسالة',file_url=NULL,file_name=NULL,file_type=NULL,is_deleted=1 WHERE id=? AND sender_id=? AND is_deleted=0",
      [messageId, req.userId],
    );
    if (update.changes === 0) return res.status(409).json({ error: 'الرسالة محذوفة بالفعل' });
    if (message.file_url?.startsWith('/uploads/')) {
      const references = await get('SELECT COUNT(*) AS count FROM messages WHERE file_url=?', [message.file_url]);
      if (references.count === 0) safeUnlinkUpload(message.file_url);
    }
    io.to(`chat:${message.chat_id}`).emit('message_removed', { messageId });
    res.json({ ok: true });
  });

  router.post('/api/messages/:messageId/reactions', authMiddleware, async (req, res) => {
    const emoji = String(req.body.emoji || '');
    try {
      const result = await toggleMessageReaction(Number(req.params.messageId), req.userId, emoji);
      res.json(result);
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message || 'تعذر تحديث التفاعل' });
    }
  });

  router.post('/api/messages/:messageId/flags', authMiddleware, async (req, res) => {
    const messageId = Number(req.params.messageId);
    const flag = String(req.body.flag || '');
    if (!['pin', 'star'].includes(flag)) {
      return res.status(400).json({ error: 'نوع التمييز غير صالح' });
    }
    const message = await get('SELECT id,chat_id,is_deleted FROM messages WHERE id=?', [messageId]);
    if (!message || message.is_deleted) return res.status(404).json({ error: 'الرسالة غير موجودة' });
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [message.chat_id, req.userId],
    );
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه الرسالة' });
    if (!(await canAccessChat(req.currentUser, message.chat_id))) {
      return res.status(403).json({ error: 'هذه المحادثة غير متاحة لمرحلتك التعليمية' });
    }
    const existing = await get(
      'SELECT 1 FROM user_message_flags WHERE user_id=? AND message_id=? AND flag=?',
      [req.userId, messageId, flag],
    );
    const active = !existing;
    if (active) {
      await run(
        'INSERT INTO user_message_flags(user_id,message_id,flag,created_at) VALUES(?,?,?,?)',
        [req.userId, messageId, flag, now()],
      );
    } else {
      await run(
        'DELETE FROM user_message_flags WHERE user_id=? AND message_id=? AND flag=?',
        [req.userId, messageId, flag],
      );
    }
    io.to(`chat:${message.chat_id}`).emit('message_flag', {
      messageId, userId: req.userId, flag, active,
    });
    res.json({ flag, active });
  });

  router.post('/api/messages/:messageId/forward', authMiddleware, async (req, res) => {
    const sourceId = Number(req.params.messageId);
    const chatId = Number(req.body.chatId);
    const source = await get('SELECT * FROM messages WHERE id=? AND is_deleted=0', [sourceId]);
    if (!source) return res.status(404).json({ error: 'الرسالة غير موجودة' });
    const sourceMember = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [source.chat_id, req.userId],
    );
    const targetMember = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [chatId, req.userId],
    );
    if (!sourceMember || !targetMember) {
      return res.status(403).json({ error: 'يجب أن تكون عضوًا في المحادثتين لإعادة التوجيه' });
    }
    if (!(await canAccessChat(req.currentUser, source.chat_id)) ||
        !(await canAccessChat(req.currentUser, chatId))) {
      return res.status(403).json({ error: 'إحدى المحادثتين غير متاحة لمرحلتك التعليمية' });
    }
    if (!source.text && !source.file_url) {
      return res.status(400).json({ error: 'لا يمكن إعادة توجيه هذه الرسالة' });
    }
    const result = await run(
      `INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at)
       VALUES(?,?,?,?,?,?,NULL,'sent',?)`,
      [chatId, req.userId, source.text, source.file_url, source.file_name, source.file_type, now()],
    );
    const message = await get(
      `SELECT m.*,u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role
       FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
      [result.id],
    );
    const decorated = decorateMessage(message);
    await broadcastNewMessage(chatId, decorated);
    res.status(201).json({ message: decorated });
  });

  router.post('/api/chats/:chatId/messages', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?',
      [chatId, req.userId],
    );
    if (!member) return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ error: 'نص الرسالة مطلوب' });
    if (text.length > maxMessageLength) {
      return res.status(400).json({ error: `نص الرسالة لا يتجاوز ${maxMessageLength} حرفًا` });
    }
    const replyCheck = await validateReplyTo(chatId, req.body.replyTo);
    if (!replyCheck.valid) return res.status(400).json({ error: replyCheck.error });

    const result = await run(
      'INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      [chatId, req.userId, text, null, null, null, replyCheck.value, 'sent', now()],
    );
    const message = await get(
      `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role FROM messages m
       JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
      [result.id],
    );
    const decorated = decorateMessage(message);
    await broadcastNewMessage(chatId, decorated);
    res.status(201).json({ message: decorated });
  });

  router.post('/api/chats/:chatId/upload', authMiddleware, upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'الملف مطلوب' });
    const chatId = Number(req.params.chatId);
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?',
      [chatId, req.userId],
    );
    if (!member) {
      fs.unlink(req.file.path, () => {});
      return res.status(403).json({ error: 'ليس لديك وصول لهذه المحادثة' });
    }
    const text = String(req.body.text || '').trim() || null;
    if (text && text.length > maxMessageLength) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: `نص الرسالة لا يتجاوز ${maxMessageLength} حرفًا` });
    }
    const replyCheck = await validateReplyTo(chatId, req.body.replyTo);
    if (!replyCheck.valid) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: replyCheck.error });
    }

    if (req.file.mimetype.startsWith('image/')) {
      const optimizedPath = path.join(uploadsDir, `${crypto.randomUUID()}.jpg`);
      await sharp(req.file.path)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toFile(optimizedPath);
      await sharp(req.file.path)
        .rotate()
        .resize({ width: 320, height: 320, fit: 'cover' })
        .jpeg({ quality: 68 })
        .toFile(`${optimizedPath}.thumb.jpg`);
      fs.unlinkSync(req.file.path);
      req.file.path = optimizedPath;
      req.file.mimetype = 'image/jpeg';
    }
    const fileUrl = `/uploads/${path.basename(req.file.path)}`;
    const result = await run(
      'INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      [chatId, req.userId, text, fileUrl, req.file.originalname, req.file.mimetype, replyCheck.value, 'sent', now()],
    );
    const message = await get(
      `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role FROM messages m
       JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
      [result.id],
    );
    const decorated = decorateMessage(message);
    await broadcastNewMessage(chatId, decorated);
    res.status(201).json({ message: decorated });
  });

  router.post('/api/chats/:chatId/attachments', authMiddleware, async (req, res) => {
    const chatId = Number(req.params.chatId);
    const attachmentId = String(req.body.attachmentId || '');
    const text = String(req.body.text || '').trim() || null;
    const attachment = await get(
      `SELECT * FROM attachments
       WHERE id=? AND user_id=? AND chat_id=? AND purpose='chat' AND status='ready'`,
      [attachmentId, req.userId, chatId],
    );
    if (!attachment || !attachment.storage_path) {
      return res.status(404).json({ error: 'المرفق غير جاهز أو غير متاح لهذه المحادثة' });
    }
    if (text && text.length > maxMessageLength) {
      return res.status(400).json({ error: `نص الرسالة لا يتجاوز ${maxMessageLength} حرفًا` });
    }
    const replyCheck = await validateReplyTo(chatId, req.body.replyTo);
    if (!replyCheck.valid) return res.status(400).json({ error: replyCheck.error });

    await run('BEGIN IMMEDIATE');
    let result;
    try {
      result = await run(
        `INSERT INTO messages(chat_id,sender_id,text,file_url,file_name,file_type,reply_to,status,created_at)
         VALUES(?,?,?,?,?,?,?,'sent',?)`,
        [
          chatId,
          req.userId,
          text,
          attachment.storage_path,
          attachment.file_name,
          attachment.mime_type,
          replyCheck.value,
          now(),
        ],
      );
      const linked = await run(
        'UPDATE attachments SET message_id=?,updated_at=? WHERE id=? AND user_id=? AND status=?',
        [String(result.id), now(), attachmentId, req.userId, 'ready'],
      );
      if (!linked.changes) throw new Error('تعذر ربط المرفق برسالة المحادثة');
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
    const message = await get(
      `SELECT m.*,u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role
       FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
      [result.id],
    );
    const decorated = decorateMessage(message);
    await broadcastNewMessage(chatId, decorated);
    res.status(201).json({ message: decorated });
  });

  return router;
}

module.exports = createChatsRouter;
