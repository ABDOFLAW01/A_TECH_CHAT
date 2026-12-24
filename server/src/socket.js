const jwt = require('jsonwebtoken');
const { jwtSecret, maxMessageLength } = require('./config');
const { all, get, run } = require('./db');
const { roleLevel } = require('./roles');
const { decorateMessage, MESSAGE_REACTIONS, now } = require('./utils');

function setupSocket(io) {
  const activeSocketCounts = new Map();

  async function getUnreadCount(chatId, userId) {
    const preference = await get(
      'SELECT cleared_before FROM chat_preferences WHERE chat_id=? AND user_id=?',
      [chatId, userId],
    );
    const unread = await get(
      `SELECT COUNT(*) AS count FROM messages
       WHERE chat_id=? AND sender_id!=? AND status!='seen' AND is_deleted=0
         AND (? IS NULL OR created_at>?)`,
      [chatId, userId, preference?.cleared_before || null, preference?.cleared_before || null],
    );
    return Number(unread?.count || 0);
  }

  async function broadcastNewMessage(chatId, message) {
    const conversationId = Number(chatId);
    const decorated = decorateMessage(message);
    const recipients = await all(
      `SELECT cm.user_id,
         (SELECT COUNT(*) FROM messages unread
          LEFT JOIN chat_preferences pref ON pref.chat_id=unread.chat_id AND pref.user_id=cm.user_id
          WHERE unread.chat_id=cm.chat_id AND unread.sender_id!=cm.user_id
            AND unread.status!='seen' AND unread.is_deleted=0
            AND (pref.cleared_before IS NULL OR unread.created_at>pref.cleared_before)) AS unread_count
       FROM chat_members cm WHERE cm.chat_id=? AND cm.user_id!=?`,
      [conversationId, Number(decorated.sender_id)],
    );
    io.to(`chat:${conversationId}`).emit('new_message', decorated);
    const summary = {
      conversation_id: conversationId,
      last_message: decorated.text || decorated.file_name ||
        (decorated.file_type?.startsWith('audio/') ? 'رسالة صوتية' : 'مرفق'),
      last_message_time: decorated.created_at,
      sender_id: Number(decorated.sender_id),
    };
    for (const recipient of recipients) {
      io.to(String(recipient.user_id)).emit('conversation_updated', {
        ...summary,
        unread_count: Number(recipient.unread_count || 0),
      });
    }
  }

  async function toggleMessageReaction(messageId, userId, emoji) {
    const isEmoji = emoji.length <= 32 &&
      /\p{Extended_Pictographic}/u.test(emoji) &&
      !/[\p{Letter}\p{Number}]/u.test(emoji);
    if (!MESSAGE_REACTIONS.has(emoji) && !isEmoji) {
      const error = new Error('التفاعل غير مدعوم');
      error.status = 400;
      throw error;
    }
    const message = await get('SELECT id,chat_id,is_deleted FROM messages WHERE id=?', [messageId]);
    if (!message || message.is_deleted) {
      const error = new Error('الرسالة غير موجودة');
      error.status = 404;
      throw error;
    }
    const member = await get(
      'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
      [message.chat_id, userId],
    );
    if (!member) {
      const error = new Error('لا يمكنك التفاعل مع رسالة خارج محادثاتك');
      error.status = 403;
      throw error;
    }
    const existing = await get(
      'SELECT emoji FROM message_reactions WHERE message_id=? AND user_id=?',
      [messageId, userId],
    );
    const active = existing?.emoji !== emoji;
    if (active) {
      await run(
        'INSERT OR REPLACE INTO message_reactions(message_id,user_id,emoji,created_at) VALUES(?,?,?,?)',
        [messageId, userId, emoji, now()],
      );
    } else {
      await run('DELETE FROM message_reactions WHERE message_id=? AND user_id=?', [messageId, userId]);
    }
    io.to(`chat:${message.chat_id}`).emit('message_reaction', {
      messageId, userId, emoji, active,
    });
    const reactions = await all(
      'SELECT user_id,emoji FROM message_reactions WHERE message_id=? ORDER BY created_at',
      [messageId],
    );
    return { active, reactions };
  }

  function connectedUserDisconnect(userId) {
    for (const socket of io.sockets.sockets.values()) {
      if (socket.userId === userId) socket.disconnect(true);
    }
  }

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('التوكن مطلوب'));
      socket.auth = jwt.verify(token, jwtSecret);
      socket.userId = Number(socket.auth.sub);
      const user = await get('SELECT is_active,suspended_until FROM users WHERE id=?', [socket.userId]);
      if (user?.suspended_until && new Date(user.suspended_until).getTime() <= Date.now()) {
        await run('UPDATE users SET is_active=1,suspended_until=NULL WHERE id=?', [socket.userId]);
        user.is_active = 1;
      }
      if (!user || !user.is_active) return next(new Error('الحساب غير متاح'));
      next();
    } catch (_error) {
      next(new Error('التوكن غير صالح'));
    }
  });

  io.on('connection', async (socket) => {
    socket.join(String(socket.userId));
    const currentCount = (activeSocketCounts.get(socket.userId) || 0) + 1;
    activeSocketCounts.set(socket.userId, currentCount);

    if (currentCount === 1) {
      await run('UPDATE users SET is_online=1,last_seen=? WHERE id=?', [now(), socket.userId]);
      io.emit('online_status', { userId: socket.userId, isOnline: true });
    }

    const joinConversation = async (payload, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const rawConversationId = payload && typeof payload === 'object'
        ? payload.conversationId ?? payload.chatId
        : payload;
      const chatId = Number(rawConversationId);
      if (!Number.isSafeInteger(chatId) || chatId <= 0) {
        respond({ joined: false });
        return;
      }
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [chatId, socket.userId],
      );
      const user = await get('SELECT role,role_frozen FROM users WHERE id=?', [socket.userId]);
      if (!member && (!user || user.role_frozen || roleLevel(user.role) < 1)) {
        respond({ joined: false });
        return;
      }
      socket.join(`chat:${chatId}`);
      respond({ joined: true });
    };
    socket.on('join_conversation', joinConversation);
    socket.on('join_room', joinConversation);

    socket.on('send_message', async ({ chatId, text, replyTo } = {}) => {
      const numericChatId = Number(chatId);
      const cleanText = String(text || '').trim();
      if (!Number.isSafeInteger(numericChatId) || numericChatId <= 0 || !cleanText) return;
      if (cleanText.length > maxMessageLength) {
        return socket.emit('socket_error', { error: `نص الرسالة لا يتجاوز ${maxMessageLength} حرفًا` });
      }
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [numericChatId, socket.userId],
      );
      if (!member) return;
      let validReplyId = null;
      if (replyTo) {
        const candidate = Number(replyTo);
        if (Number.isSafeInteger(candidate) && candidate > 0) {
          const exists = await get(
            'SELECT id FROM messages WHERE id=? AND chat_id=?',
            [candidate, numericChatId],
          );
          if (exists) validReplyId = candidate;
        }
      }
      const result = await run(
        'INSERT INTO messages(chat_id,sender_id,text,reply_to,status,created_at) VALUES(?,?,?,?,?,?)',
        [numericChatId, socket.userId, cleanText, validReplyId, 'sent', now()],
      );
      const message = await get(
        `SELECT m.*, u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role FROM messages m
         JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
        [result.id],
      );
      await broadcastNewMessage(numericChatId, message);
    });

    socket.on('typing', async ({ chatId, isTyping } = {}) => {
      const numericChatId = Number(chatId);
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [numericChatId, socket.userId],
      );
      if (!member) return;
      socket.to(`chat:${numericChatId}`).emit('typing', {
        chatId: numericChatId,
        userId: socket.userId,
        isTyping: Boolean(isTyping),
      });
    });

    socket.on('recording_audio', async ({ chatId, isRecording } = {}) => {
      const numericChatId = Number(chatId);
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [numericChatId, socket.userId],
      );
      if (!member) return;
      socket.to(`chat:${numericChatId}`).emit('recording_audio', {
        chatId: numericChatId,
        userId: socket.userId,
        isRecording: Boolean(isRecording),
      });
    });

    socket.on('message_reaction', async ({ messageId, emoji } = {}) => {
      try {
        await toggleMessageReaction(Number(messageId), socket.userId, String(emoji || ''));
      } catch (error) {
        socket.emit('socket_error', { error: error.message || 'تعذر تحديث التفاعل' });
      }
    });

    socket.on('message_delivered', async ({ messageId } = {}) => {
      const message = await get('SELECT * FROM messages WHERE id=?', [Number(messageId)]);
      if (!message || message.sender_id === socket.userId) return;
      if (message.status === 'seen') return;
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [message.chat_id, socket.userId],
      );
      if (!member) return;
      await run(
        "UPDATE messages SET status='delivered',delivered_at=COALESCE(delivered_at,?) WHERE id=? AND status='sent'",
        [now(), message.id],
      );
      io.to(`chat:${message.chat_id}`).emit('message_delivered', { messageId: message.id });
    });

    socket.on('message_seen', async ({ chatId, messageId } = {}) => {
      const numericChatId = Number(chatId);
      const numericMessageId = Number(messageId);
      const message = await get(
        'SELECT id,sender_id FROM messages WHERE id=? AND chat_id=?',
        [numericMessageId, numericChatId],
      );
      if (!message || message.sender_id === socket.userId) return;
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [numericChatId, socket.userId],
      );
      if (!member) return;
      await run(
        "UPDATE messages SET status='seen',seen_at=COALESCE(seen_at,?) WHERE id=? AND chat_id=?",
        [now(), numericMessageId, numericChatId],
      );
      io.to(String(socket.userId)).emit('chat_unread_count', {
        chatId: numericChatId,
        unreadCount: await getUnreadCount(numericChatId, socket.userId),
      });
      io.to(`chat:${numericChatId}`).emit('message_seen', {
        chatId: numericChatId,
        messageId: numericMessageId,
        userId: socket.userId,
      });
    });

    socket.on('call_signal', async ({ callId, signalType, payload } = {}) => {
      const numericCallId = Number(callId);
      if (!Number.isSafeInteger(numericCallId) || numericCallId <= 0 ||
          !['offer', 'answer', 'ice-candidate'].includes(signalType) ||
          !payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return;
      }
      if (JSON.stringify(payload).length > 16000) return;
      const call = await get('SELECT chat_id,status FROM calls WHERE id=?', [numericCallId]);
      if (!call || !['ringing', 'answered'].includes(call.status)) return;
      const chat = await get('SELECT type FROM chats WHERE id=?', [call.chat_id]);
      if (chat?.type !== 'direct') return;
      const member = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [call.chat_id, socket.userId],
      );
      if (!member) return;
      const recipients = await all(
        'SELECT user_id FROM chat_members WHERE chat_id=? AND user_id!=?',
        [call.chat_id, socket.userId],
      );
      if (recipients.length !== 1) return;
      io.to(String(recipients[0].user_id)).emit('call_signal', {
        callId: numericCallId,
        chatId: call.chat_id,
        fromUserId: socket.userId,
        signalType,
        payload,
      });
    });

    socket.on('disconnect', async () => {
      const remaining = Math.max(0, (activeSocketCounts.get(socket.userId) || 1) - 1);
      if (remaining === 0) {
        activeSocketCounts.delete(socket.userId);
        const lastSeen = now();
        await run(
          'UPDATE users SET is_online=0,last_seen=? WHERE id=?',
          [lastSeen, socket.userId],
        );
        io.emit('online_status', { userId: socket.userId, isOnline: false, lastSeen });
      } else {
        activeSocketCounts.set(socket.userId, remaining);
      }
    });
  });

  return { broadcastNewMessage, toggleMessageReaction, connectedUserDisconnect };
}

module.exports = setupSocket;
