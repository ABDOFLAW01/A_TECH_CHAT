const express = require('express');
const { all, get, run } = require('../db');
const { issueEmailVerification } = require('../email');
const {
  authMiddleware,
  adminMiddleware,
  requireRank,
  writeAdminLog,
  otpRequestLimiter,
} = require('../middleware');
const { FOUNDER_EMAIL, roleLevel, canAssignRole } = require('../roles');
const { provisionTeacherCommunities } = require('../education');
const {
  activeStatus, canManageTarget, decorateMessage, now, publicUser, safeUnlinkUpload,
  signUploadUrl,
} = require('../utils');

function createAdminRouter({ connectedUserDisconnect, io }) {
  const router = express.Router();

  async function permanentlyDeleteUser(actor, target) {
    const actorId = Number(actor.id);
    const targetId = Number(target.id);
    if (!Number.isSafeInteger(actorId) || !Number.isSafeInteger(targetId)) {
      throw new Error('Invalid user identifiers');
    }

    const fileRows = await all(
      `SELECT file_url AS url FROM messages
       WHERE sender_id=? OR chat_id IN (SELECT id FROM chats WHERE created_by=?)
       UNION SELECT avatar_url AS url FROM users WHERE id=?
       UNION SELECT cover_url AS url FROM users WHERE id=?
       UNION SELECT media_url AS url FROM statuses WHERE user_id=?`,
      [targetId, targetId, targetId, targetId, targetId],
    );

    const ownedChatRows = await all('SELECT id FROM chats WHERE created_by=?', [targetId]);
    const emptyMemberChatRows = await all(
      `SELECT cm.chat_id AS id FROM chat_members cm
       WHERE cm.user_id=?
         AND NOT EXISTS (
           SELECT 1 FROM chat_members other
           WHERE other.chat_id=cm.chat_id AND other.user_id!=?
         )`,
      [targetId, targetId],
    );
    const chatIdsToDelete = [...new Set([
      ...ownedChatRows.map((row) => Number(row.id)),
      ...emptyMemberChatRows.map((row) => Number(row.id)),
    ])];
    const placeholders = chatIdsToDelete.map(() => '?').join(',');

    await run('BEGIN IMMEDIATE');
    try {
      await run(
        `INSERT INTO admin_logs(actor_user_id,actor_email,action,target_user_id,target_email,details,created_at)
         SELECT a.id,a.email,'user_permanently_deleted',t.id,t.email,'permanent account removal',?
         FROM users a JOIN users t ON t.id=? WHERE a.id=?`,
        [now(), targetId, actorId],
      );

      if (chatIdsToDelete.length) {
        await run(
          `UPDATE messages SET reply_to=NULL
           WHERE reply_to IN (SELECT id FROM messages WHERE sender_id=? OR chat_id IN (${placeholders}))`,
          [targetId, ...chatIdsToDelete],
        );
        await run(
          `DELETE FROM message_queue WHERE recipient_id=? OR chat_id IN (${placeholders})`,
          [targetId, ...chatIdsToDelete],
        );
        await run(
          `DELETE FROM calls WHERE caller_id=? OR chat_id IN (${placeholders})`,
          [targetId, ...chatIdsToDelete],
        );
        await run(
          `DELETE FROM community_chats WHERE chat_id IN (${placeholders})`,
          chatIdsToDelete,
        );
        await run(
          `DELETE FROM messages WHERE sender_id=? OR chat_id IN (${placeholders})`,
          [targetId, ...chatIdsToDelete],
        );
        await run(`DELETE FROM chats WHERE id IN (${placeholders})`, chatIdsToDelete);
      } else {
        await run(
          'UPDATE messages SET reply_to=NULL WHERE reply_to IN (SELECT id FROM messages WHERE sender_id=?)',
          [targetId],
        );
        await run('DELETE FROM message_queue WHERE recipient_id=?', [targetId]);
        await run('DELETE FROM calls WHERE caller_id=?', [targetId]);
        await run('DELETE FROM messages WHERE sender_id=?', [targetId]);
      }

      await run(
        'DELETE FROM user_reports WHERE reporter_id=? OR target_user_id=? OR reviewed_by=?',
        [targetId, targetId, targetId],
      );
      await run('DELETE FROM user_warnings WHERE issued_by=? OR target_user_id=?', [targetId, targetId]);
      await run('DELETE FROM announcements WHERE created_by=?', [targetId]);
      await run('DELETE FROM community_events WHERE created_by=?', [targetId]);
      await run(
        'UPDATE attendance_records SET marked_by=? WHERE marked_by=?',
        [actorId, targetId],
      );
      await run(
        `UPDATE absence_escalations
         SET excused_by=CASE WHEN excused_by=? THEN NULL ELSE excused_by END,
             reinstated_by=CASE WHEN reinstated_by=? THEN NULL ELSE reinstated_by END
         WHERE excused_by=? OR reinstated_by=?`,
        [targetId, targetId, targetId, targetId],
      );
      await run('DELETE FROM resources WHERE created_by=?', [targetId]);
      await run('UPDATE resources SET reviewed_by=NULL WHERE reviewed_by=?', [targetId]);
      await run('DELETE FROM teacher_posts WHERE teacher_id=?', [targetId]);
      await run('UPDATE teacher_posts SET reviewed_by=NULL WHERE reviewed_by=?', [targetId]);
      await run('UPDATE teacher_applications SET reviewed_by=NULL WHERE reviewed_by=?', [targetId]);
      await run('DELETE FROM communities WHERE created_by=?', [targetId]);
      await run('DELETE FROM statuses WHERE user_id=?', [targetId]);
      await run('DELETE FROM otp_codes WHERE contact=(SELECT email FROM users WHERE id=?)', [targetId]);
      await run('DELETE FROM chat_members WHERE user_id=?', [targetId]);
      await run('UPDATE platform_settings SET updated_by=NULL WHERE updated_by=?', [targetId]);
      await run('DELETE FROM users WHERE id=?', [targetId]);
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }

    connectedUserDisconnect(targetId);

    for (const row of fileRows) {
      if (!row.url?.startsWith('/uploads/')) continue;
      const references = await get(
        `SELECT (SELECT COUNT(*) FROM messages WHERE file_url=?)
          + (SELECT COUNT(*) FROM users WHERE avatar_url=? OR cover_url=?)
          + (SELECT COUNT(*) FROM statuses WHERE media_url=?) AS count`,
        [row.url, row.url, row.url, row.url],
      );
      if (references.count === 0) safeUnlinkUpload(row.url);
    }
  }

  router.get('/api/admin/overview', authMiddleware, adminMiddleware, async (_req, res) => {
    const users = await get('SELECT COUNT(*) AS count FROM users');
    const verified = await get('SELECT COUNT(*) AS count FROM users WHERE email_verified=1');
    const active = await get('SELECT COUNT(*) AS count FROM users WHERE is_active=1');
    const chats = await get('SELECT COUNT(*) AS count FROM chats');
    const messages = await get('SELECT COUNT(*) AS count FROM messages');
    res.json({
      users: users.count,
      verifiedUsers: verified.count,
      activeUsers: active.count,
      chats: chats.count,
      messages: messages.count,
    });
  });

  router.get('/api/admin/teacher-applications', authMiddleware, requireRank(8), async (_req, res) => {
    const applications = await all(
      `SELECT a.id,a.status,a.created_at,a.reviewed_at,a.rejection_reason,
         u.id AS user_id,u.name,u.email,u.education_stage
       FROM teacher_applications a JOIN users u ON u.id=a.user_id
       ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                a.created_at ASC`,
    );
    res.json({ applications });
  });

  router.post('/api/admin/teacher-applications/:applicationId/review', authMiddleware, requireRank(8), async (req, res) => {
    const applicationId = Number(req.params.applicationId);
    const decision = String(req.body.decision || '');
    const reason = String(req.body.reason || '').trim().slice(0, 500);
    if (!Number.isSafeInteger(applicationId) || applicationId <= 0 ||
        !['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'بيانات مراجعة طلب المعلم غير صالحة' });
    }
    const application = await get(
      `SELECT a.*,u.id AS user_id,u.email,u.name,u.role
       FROM teacher_applications a JOIN users u ON u.id=a.user_id
       WHERE a.id=?`,
      [applicationId],
    );
    if (!application) return res.status(404).json({ error: 'طلب المعلم غير موجود' });
    if (application.status !== 'pending') {
      return res.status(409).json({ error: 'تمت مراجعة هذا الطلب بالفعل' });
    }
    const reviewedAt = now();
    const newRole = decision === 'approved' ? 'teacher' : application.role;
    await run('BEGIN IMMEDIATE');
    try {
      const reviewResult = await run(
        `UPDATE teacher_applications SET status=?,reviewed_by=?,reviewed_at=?,rejection_reason=?
         WHERE id=? AND status='pending'`,
        [decision, req.userId, reviewedAt, reason, applicationId],
      );
      if (!reviewResult.changes) {
        await run('ROLLBACK');
        return res.status(409).json({ error: 'تمت مراجعة هذا الطلب بالفعل' });
      }
      await run(
        `UPDATE users SET teacher_approval_status=?,teacher_approved_by=?,teacher_approved_at=?,
           teacher_rejection_reason=?,role=? WHERE id=?`,
        [decision, decision === 'approved' ? req.userId : null,
          decision === 'approved' ? reviewedAt : null, reason, newRole, application.user_id],
      );
      if (decision === 'approved') {
        await provisionTeacherCommunities(application.user_id);
      }
      await run(
        `INSERT INTO admin_notifications(recipient_id,type,payload,created_at)
         VALUES(?,'teacher_application_result',?,?)`,
        [application.user_id, JSON.stringify({ status: decision, reason }), reviewedAt],
      );
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
    await writeAdminLog(req.currentUser, `teacher_application_${decision}`, {
      ...application,
      id: application.user_id,
    }, reason);
    io?.to(String(application.user_id)).emit('admin_notification', {
      type: 'teacher_application_result',
      payload: { status: decision, reason },
      createdAt: reviewedAt,
    });
    res.json({ ok: true, status: decision });
  });

  router.delete('/api/admin/teacher-applications/:applicationId', authMiddleware, requireRank(8), async (req, res) => {
    const applicationId = Number(req.params.applicationId);
    if (!Number.isSafeInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({ error: 'معرّف الطلب غير صالح' });
    }
    const application = await get('SELECT * FROM teacher_applications WHERE id=?', [applicationId]);
    if (!application) return res.status(404).json({ error: 'طلب المعلم غير موجود' });
    await run('DELETE FROM teacher_applications WHERE id=?', [applicationId]);
    await writeAdminLog(req.currentUser, 'teacher_application_deleted', {
      id: application.user_id,
    }, `application=${applicationId}`);
    res.json({ ok: true });
  });

  router.get('/api/admin/notifications', authMiddleware, requireRank(8), async (req, res) => {
    const notifications = await all(
      `SELECT id,type,payload,read_at,created_at FROM admin_notifications
       WHERE recipient_id=? ORDER BY id DESC LIMIT 50`,
      [req.userId],
    );
    res.json({
      notifications: notifications.map((notification) => ({
        ...notification,
        payload: JSON.parse(notification.payload || '{}'),
      })),
    });
  });

  router.patch('/api/admin/notifications/:notificationId/read', authMiddleware, requireRank(8), async (req, res) => {
    const notificationId = Number(req.params.notificationId);
    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({ error: 'معرّف الإشعار غير صالح' });
    }
    await run(
      'UPDATE admin_notifications SET read_at=? WHERE id=? AND recipient_id=?',
      [now(), notificationId, req.userId],
    );
    res.json({ ok: true });
  });

  router.get('/api/admin/chats', authMiddleware, requireRank(2), async (req, res) => {
    const search = String(req.query.search || '').trim().slice(0, 100);
    const pattern = `%${search}%`;
    const chats = await all(
      `SELECT c.id,c.type,c.name,c.created_at,
        (SELECT COUNT(*) FROM chat_members cm WHERE cm.chat_id=c.id) AS member_count,
        (SELECT GROUP_CONCAT(u.name, ', ')
         FROM chat_members cm JOIN users u ON u.id=cm.user_id
         WHERE cm.chat_id=c.id) AS participants,
        (SELECT COALESCE(NULLIF(m.text,''),NULLIF(m.file_name,''),'مرفق')
         FROM messages m WHERE m.chat_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
        (SELECT m.created_at FROM messages m
         WHERE m.chat_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message_time,
        (SELECT COUNT(*) FROM messages m WHERE m.chat_id=c.id) AS message_count
       FROM chats c
       WHERE ?='' OR COALESCE(c.name,'') LIKE ?
         OR EXISTS (
           SELECT 1 FROM chat_members cm JOIN users u ON u.id=cm.user_id
           WHERE cm.chat_id=c.id AND (u.name LIKE ? OR u.email LIKE ?)
         )
       ORDER BY COALESCE(last_message_time,c.created_at) DESC,c.id DESC
       LIMIT 200`,
      [search, pattern, pattern, pattern],
    );
    res.json({ chats });
  });

  router.get('/api/admin/chats/:chatId/messages', authMiddleware, requireRank(2), async (req, res) => {
    const chatId = Number(req.params.chatId);
    if (!Number.isSafeInteger(chatId) || chatId <= 0) {
      return res.status(400).json({ error: 'معرّف المحادثة غير صالح' });
    }
    const chat = await get('SELECT id,type,name FROM chats WHERE id=?', [chatId]);
    if (!chat) return res.status(404).json({ error: 'المحادثة غير موجودة' });
    const search = String(req.query.search || '').trim().slice(0, 200);
    const pattern = `%${search}%`;
    const messages = await all(
      `SELECT m.*,u.name AS sender_name,u.avatar_url AS sender_avatar_url,u.role AS sender_role
       FROM messages m JOIN users u ON u.id=m.sender_id
       WHERE m.chat_id=? AND (?='' OR COALESCE(m.text,'') LIKE ? OR COALESCE(m.file_name,'') LIKE ?)
       ORDER BY m.id DESC LIMIT 200`,
      [chatId, search, pattern, pattern],
    );
    res.json({
      chat,
      messages: messages.reverse().map(decorateMessage),
    });
  });

  router.get('/api/admin/statuses', authMiddleware, requireRank(2), async (req, res) => {
    const search = String(req.query.search || '').trim().slice(0, 100);
    const pattern = `%${search}%`;
    const statuses = await all(
      `SELECT s.id,s.user_id,s.text,s.media_url,s.media_type,s.background_color,
         s.created_at,s.expires_at,u.name AS user_name,u.email AS user_email,
         u.role AS user_role,u.avatar_url AS user_avatar_url,
         (SELECT COUNT(*) FROM status_views sv WHERE sv.status_id=s.id) AS views_count
       FROM statuses s JOIN users u ON u.id=s.user_id
       WHERE s.expires_at>? AND (?='' OR u.name LIKE ? OR u.email LIKE ? OR s.text LIKE ?)
       ORDER BY s.created_at DESC,s.id DESC LIMIT 200`,
      [now(), search, pattern, pattern, pattern],
    );
    res.json({
      statuses: statuses.map((status) => ({
        id: status.id,
        userId: status.user_id,
        userName: status.user_name,
        userEmail: status.user_email,
        userRole: status.user_role,
        userAvatarUrl: signUploadUrl(status.user_avatar_url),
        text: status.text || '',
        mediaUrl: signUploadUrl(status.media_url),
        mediaType: status.media_type,
        backgroundColor: status.background_color,
        viewsCount: Number(status.views_count || 0),
        createdAt: status.created_at,
        expiresAt: status.expires_at,
      })),
    });
  });

  router.delete('/api/admin/statuses/:statusId', authMiddleware, requireRank(3), async (req, res) => {
    const statusId = Number(req.params.statusId);
    if (!Number.isSafeInteger(statusId) || statusId <= 0) {
      return res.status(400).json({ error: 'معرّف الحالة غير صالح' });
    }
    const status = await get(
      `SELECT s.*,u.id AS author_id,u.name AS author_name,u.email AS author_email,
         u.role AS author_role
       FROM statuses s JOIN users u ON u.id=s.user_id WHERE s.id=?`,
      [statusId],
    );
    if (!status) return res.status(404).json({ error: 'الحالة غير موجودة' });
    const author = { id: status.author_id, role: status.author_role, email: status.author_email };
    if (!canManageTarget(req.currentUser, author) ||
        author.email.toLowerCase() === FOUNDER_EMAIL) {
      return res.status(403).json({ error: 'لا يجوز حذف حالة شخص برتبة مساوية أو أعلى منك' });
    }

    await run('DELETE FROM statuses WHERE id=?', [statusId]);
    await writeAdminLog(req.currentUser, 'status_deleted', author, `status=${statusId}`);
    if (status.media_url?.startsWith('/uploads/')) {
      const references = await get(
        `SELECT (SELECT COUNT(*) FROM messages WHERE file_url=?)
          + (SELECT COUNT(*) FROM users WHERE avatar_url=? OR cover_url=?)
          + (SELECT COUNT(*) FROM statuses WHERE media_url=?) AS count`,
        [status.media_url, status.media_url, status.media_url, status.media_url],
      );
      if (references.count === 0) safeUnlinkUpload(status.media_url);
    }
    res.json({ ok: true });
  });

  router.get('/api/admin/calls', authMiddleware, requireRank(2), async (req, res) => {
    const search = String(req.query.search || '').trim().slice(0, 100);
    const pattern = `%${search}%`;
    const calls = await all(
      `SELECT cl.id,cl.chat_id,cl.caller_id,cl.type,cl.status,cl.duration_seconds,
         cl.started_at,cl.ended_at,c.type AS chat_type,c.name AS chat_name,
         caller.name AS caller_name,caller.email AS caller_email,caller.role AS caller_role,
         (SELECT GROUP_CONCAT(u.name, ', ')
          FROM chat_members cm JOIN users u ON u.id=cm.user_id
          WHERE cm.chat_id=cl.chat_id) AS participants
       FROM calls cl
       JOIN chats c ON c.id=cl.chat_id
       JOIN users caller ON caller.id=cl.caller_id
       WHERE ?='' OR caller.name LIKE ? OR caller.email LIKE ?
         OR COALESCE(c.name,'') LIKE ?
         OR EXISTS (
           SELECT 1 FROM chat_members cm JOIN users u ON u.id=cm.user_id
           WHERE cm.chat_id=cl.chat_id AND (u.name LIKE ? OR u.email LIKE ?)
         )
       ORDER BY cl.id DESC LIMIT 200`,
      [search, pattern, pattern, pattern, pattern, pattern],
    );
    res.json({ calls });
  });

  router.get('/api/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
    const search = `%${String(req.query.search || '').trim()}%`;
    const users = await all(
      `SELECT id,name,email,about,role,role_frozen,email_verified,is_active,suspended_until,avatar_url,cover_url,theme,accent_color,created_at,last_seen
       FROM users WHERE name LIKE ? OR email LIKE ? ORDER BY id DESC LIMIT 200`,
      [search, search],
    );
    res.json({
      users: users.map((user) => ({
        ...publicUser(user),
        isActive: activeStatus(user),
        createdAt: user.created_at,
        suspendedUntil: user.suspended_until,
      })),
    });
  });

  router.patch('/api/admin/users/:userId', authMiddleware, adminMiddleware, async (req, res) => {
    const targetId = Number(req.params.userId);
    const target = await get('SELECT * FROM users WHERE id=?', [targetId]);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
    if (!canManageTarget(req.currentUser, target) ||
        target.email.toLowerCase() === FOUNDER_EMAIL) {
      return res.status(403).json({ error: 'لا يمكنك إدارة حساب برتبة مساوية أو أعلى منك' });
    }
    const changes = Object.keys(req.body);
    if (!changes.length || changes.some((key) =>
      !['role', 'isActive', 'roleFrozen', 'suspendHours'].includes(key)) ||
        (req.body.suspendHours !== undefined && req.body.isActive !== false)) {
      return res.status(400).json({ error: 'بيانات التعديل غير صالحة' });
    }
    let role = target.role;
    if (req.body.role !== undefined) {
      role = String(req.body.role);
      if (!canAssignRole(req.currentUser, target, role)) {
        return res.status(403).json({ error: 'لا تملك صلاحية تعيين هذه الرتبة أو خفضها' });
      }
    }
    let isActive = Boolean(target.is_active);
    let suspendedUntil = target.suspended_until;
    if (req.body.isActive !== undefined) {
      if (typeof req.body.isActive !== 'boolean') {
        return res.status(400).json({ error: 'حالة الحساب غير صالحة' });
      }
      const actorLevel = roleLevel(req.currentUser.role);
      if (actorLevel < 3) {
        return res.status(403).json({ error: 'رتبتك لا تسمح بإيقاف الحسابات' });
      }
      isActive = req.body.isActive;
      if (isActive) {
        suspendedUntil = null;
      } else {
        const maxHours = actorLevel === 3 ? 24 : actorLevel === 4 ? 168 : null;
        const requestedHours = req.body.suspendHours === undefined
          ? maxHours
          : Number(req.body.suspendHours);
        if (requestedHours !== null &&
            (!Number.isFinite(requestedHours) || requestedHours <= 0 || requestedHours > maxHours)) {
          return res.status(400).json({ error: `مدة الإيقاف يجب ألا تتجاوز ${maxHours} ساعة` });
        }
        suspendedUntil = requestedHours === null
          ? null
          : new Date(Date.now() + requestedHours * 60 * 60 * 1000).toISOString();
      }
    }
    let roleFrozen = Boolean(target.role_frozen);
    if (req.body.roleFrozen !== undefined) {
      if (typeof req.body.roleFrozen !== 'boolean' || roleLevel(req.currentUser.role) < 4) {
        return res.status(403).json({ error: 'لا تملك صلاحية تجميد الرتب' });
      }
      roleFrozen = req.body.roleFrozen;
    }
    await run(
      'UPDATE users SET role=?,is_active=?,suspended_until=?,role_frozen=? WHERE id=?',
      [role, isActive ? 1 : 0, suspendedUntil, roleFrozen ? 1 : 0, targetId],
    );
    const action = changes.map((key) => `${key}:${String(req.body[key])}`).join(', ');
    await writeAdminLog(req.currentUser, 'user_updated', target, action);
    if (!isActive || role !== target.role || roleFrozen !== Boolean(target.role_frozen)) {
      connectedUserDisconnect(targetId);
    }
    const updated = await get('SELECT * FROM users WHERE id=?', [targetId]);
    res.json({
      user: {
        ...publicUser(updated),
        isActive: activeStatus(updated),
        suspendedUntil: updated.suspended_until,
      },
    });
  });

  router.delete('/api/admin/users/:userId/permanent', authMiddleware, requireRank(5), async (req, res) => {
    const target = await get('SELECT * FROM users WHERE id=?', [Number(req.params.userId)]);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
    if (!canManageTarget(req.currentUser, target) || target.email.toLowerCase() === FOUNDER_EMAIL) {
      return res.status(403).json({ error: 'لا يمكنك حذف حساب برتبة مساوية أو أعلى منك' });
    }
    if (String(req.body?.confirmEmail || '').trim().toLowerCase() !== target.email.toLowerCase()) {
      return res.status(400).json({ error: 'أدخل البريد الإلكتروني للحساب لتأكيد الحذف النهائي' });
    }
    try {
      await permanentlyDeleteUser(req.currentUser, target);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' ||
          /FOREIGN KEY constraint failed/i.test(String(error.message || ''))) {
        console.error('Account deletion blocked by a remaining foreign-key reference', {
          actorId: req.userId,
          targetId: target.id,
          sqliteCode: error.code,
        });
        return res.status(409).json({
          error: 'تعذر حذف الحساب بسبب سجلات مرتبطة لم يتم تنظيفها. لم يُحذف الحساب؛ تواصل مع الدعم مع ذكر معرّف الحساب.',
          userId: target.id,
        });
      }
      console.error('Account deletion failed', {
        actorId: req.userId,
        targetId: target.id,
        error: error.message,
      });
      return res.status(500).json({
        error: 'تعذر إكمال حذف الحساب. لم يُحذف الحساب؛ حاول مرة أخرى أو تواصل مع الدعم.',
      });
    }
    res.json({ ok: true });
  });

  router.post('/api/admin/users/:userId/verification-reminder', authMiddleware, requireRank(5), otpRequestLimiter, async (req, res) => {
    const target = await get('SELECT * FROM users WHERE id=?', [Number(req.params.userId)]);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
    if (!canManageTarget(req.currentUser, target) ||
        target.email.toLowerCase() === FOUNDER_EMAIL) {
      return res.status(403).json({ error: 'لا يمكنك إدارة حساب برتبة مساوية أو أعلى منك' });
    }
    if (target.email_verified) {
      return res.status(409).json({ error: 'البريد الإلكتروني مؤكد بالفعل' });
    }
    try {
      await issueEmailVerification(target);
      await writeAdminLog(req.currentUser, 'verification_reminder_sent', target, 'email remains unable to log in until verified');
      res.json({ ok: true, message: 'تم إرسال رمز التحقق. الحساب غير المؤكد لا يستطيع تسجيل الدخول.' });
    } catch (error) {
      res.status(error.status || 502).json({ error: error.message || 'تعذر إرسال رسالة التحقق' });
    }
  });

  router.get('/api/admin/reports', authMiddleware, requireRank(2), async (_req, res) => {
    const reports = await all(
      `SELECT r.*, reporter.name AS reporter_name, target.name AS target_name,
        reviewer.name AS reviewer_name
       FROM user_reports r
       JOIN users reporter ON reporter.id=r.reporter_id
       JOIN users target ON target.id=r.target_user_id
       LEFT JOIN users reviewer ON reviewer.id=r.reviewed_by
       ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.id DESC LIMIT 200`,
    );
    res.json({ reports });
  });

  router.get('/api/admin/moderators', authMiddleware, requireRank(2), async (_req, res) => {
    const moderators = await all(
      `SELECT u.id,u.name,u.email,u.role,u.role_frozen,u.is_active,
        (SELECT COUNT(*) FROM user_reports r WHERE r.target_user_id=u.id) AS report_count,
        (SELECT COUNT(*) FROM user_warnings w WHERE w.target_user_id=u.id) AS warning_count
       FROM users u WHERE u.role IN ('moderator','senior_moderator','supervisor','head_of_moderation')
       ORDER BY CASE u.role WHEN 'head_of_moderation' THEN 0 WHEN 'supervisor' THEN 1
         WHEN 'senior_moderator' THEN 2 ELSE 3 END,u.id`,
    );
    res.json({ moderators });
  });

  router.patch('/api/admin/reports/:reportId', authMiddleware, requireRank(2), async (req, res) => {
    const status = String(req.body.status || '');
    if (!['reviewed', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'حالة البلاغ غير صالحة' });
    }
    const report = await get('SELECT * FROM user_reports WHERE id=?', [Number(req.params.reportId)]);
    if (!report) return res.status(404).json({ error: 'البلاغ غير موجود' });
    await run('UPDATE user_reports SET status=?,reviewed_by=? WHERE id=?', [
      status, req.userId, report.id,
    ]);
    await writeAdminLog(req.currentUser, 'report_reviewed', null, `report=${report.id}; status=${status}`);
    res.json({ ok: true });
  });

  router.post('/api/reports', authMiddleware, async (req, res) => {
    const targetId = Number(req.body.targetUserId);
    const messageId = req.body.messageId ? Number(req.body.messageId) : null;
    const chatId = req.body.chatId ? Number(req.body.chatId) : null;
    const reason = String(req.body.reason || '').trim();
    if (!targetId || targetId === req.userId || reason.length < 5 || reason.length > 1000) {
      return res.status(400).json({ error: 'بيانات البلاغ غير مكتملة أو غير صالحة' });
    }
    const target = await get('SELECT id FROM users WHERE id=?', [targetId]);
    if (!target) return res.status(404).json({ error: 'العضو غير موجود' });
    if (messageId) {
      const message = await get(
        'SELECT id,chat_id,sender_id FROM messages WHERE id=?',
        [messageId],
      );
      if (!message || message.sender_id !== targetId ||
          (chatId && Number(message.chat_id) !== chatId)) {
        return res.status(400).json({ error: 'الرسالة لا تطابق العضو المبلّغ عنه' });
      }
      const membership = await get(
        'SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?',
        [message.chat_id, req.userId],
      );
      if (!membership && (roleLevel(req.currentUser.role) < 1 || req.currentUser.role_frozen)) {
        return res.status(403).json({ error: 'لا يمكنك الإبلاغ عن هذه الرسالة' });
      }
    }
    const result = await run(
      'INSERT INTO user_reports(reporter_id,target_user_id,chat_id,message_id,reason,created_at) VALUES(?,?,?,?,?,?)',
      [req.userId, targetId, chatId, messageId, reason, now()],
    );
    res.status(201).json({ reportId: result.id, status: 'open' });
  });

  router.post('/api/admin/users/:userId/warnings', authMiddleware, requireRank(2), async (req, res) => {
    const target = await get('SELECT * FROM users WHERE id=?', [Number(req.params.userId)]);
    const reason = String(req.body.reason || '').trim();
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
    if (!canManageTarget(req.currentUser, target) || target.email.toLowerCase() === FOUNDER_EMAIL) {
      return res.status(403).json({ error: 'لا يمكنك توجيه إنذار لرتبة مساوية أو أعلى منك' });
    }
    if (roleLevel(req.currentUser.role) === 2 && roleLevel(target.role) !== 1) {
      return res.status(403).json({ error: 'كبير المراقبين يوجه الإنذارات للمراقبين فقط' });
    }
    if (reason.length < 5 || reason.length > 1000) {
      return res.status(400).json({ error: 'سبب الإنذار يجب أن يكون بين 5 و1000 حرف' });
    }
    const result = await run(
      'INSERT INTO user_warnings(issued_by,target_user_id,reason,created_at) VALUES(?,?,?,?)',
      [req.userId, target.id, reason, now()],
    );
    await writeAdminLog(req.currentUser, 'user_warned', target, `warning=${result.id}; ${reason}`);
    res.status(201).json({ warningId: result.id });
  });

  router.get('/api/admin/logs', authMiddleware, requireRank(8), async (_req, res) => {
    const logs = await all(
      `SELECT id,actor_user_id,actor_email,action,target_user_id,target_email,details,created_at
       FROM admin_logs ORDER BY id DESC LIMIT 500`,
    );
    res.json({ logs });
  });

  router.get('/api/platform/settings', authMiddleware, async (_req, res) => {
    const settings = await all('SELECT key,value FROM platform_settings');
    res.json({ settings: Object.fromEntries(settings.map(({ key, value }) => [key, value])) });
  });

  router.get('/api/admin/settings', authMiddleware, requireRank(8), async (_req, res) => {
    const settings = await all('SELECT key,value,updated_at FROM platform_settings ORDER BY key');
    res.json({
      settings: Object.fromEntries(settings.map(({ key, value, updated_at }) =>
        [key, { value, updatedAt: updated_at }])),
    });
  });

  router.patch('/api/admin/settings', authMiddleware, requireRank(8), async (req, res) => {
    const banner = String(req.body.announcementBanner || '').trim();
    if (banner.length > 300) {
      return res.status(400).json({ error: 'إعلان المنصة لا يتجاوز 300 حرف' });
    }
    await run(
      `INSERT INTO platform_settings(key,value,updated_by,updated_at) VALUES('announcement_banner',?,?,?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
      [banner, req.userId, now()],
    );
    await writeAdminLog(req.currentUser, 'platform_settings_updated', null, 'announcement_banner');
    res.json({ announcementBanner: banner });
  });

  router.get('/api/announcements', authMiddleware, async (_req, res) => {
    res.json({
      announcements: await all(
        `SELECT a.id,a.created_by,a.title,a.body,a.created_at,u.name AS author_name,u.role AS author_role
         FROM announcements a JOIN users u ON u.id=a.created_by
         ORDER BY a.id DESC LIMIT 100`,
      ),
    });
  });

  router.post('/api/announcements', authMiddleware, requireRank(5), async (req, res) => {
    const title = String(req.body.title || '').trim();
    const body = String(req.body.body || '').trim();
    if (title.length < 2 || title.length > 100 || body.length < 2 || body.length > 3000) {
      return res.status(400).json({ error: 'عنوان الإعلان ومحتواه غير صالحين' });
    }
    const result = await run(
      'INSERT INTO announcements(created_by,title,body,created_at) VALUES(?,?,?,?)',
      [req.userId, title, body, now()],
    );
    await writeAdminLog(req.currentUser, 'announcement_created', null, `announcement=${result.id}`);
    res.status(201).json({ id: result.id, title, body, created_at: now(), created_by: req.userId });
  });

  router.delete('/api/announcements/:announcementId', authMiddleware, requireRank(5), async (req, res) => {
    const announcement = await get(
      'SELECT a.*,u.role AS author_role,u.id AS author_id FROM announcements a JOIN users u ON u.id=a.created_by WHERE a.id=?',
      [Number(req.params.announcementId)],
    );
    if (!announcement) return res.status(404).json({ error: 'الإعلان غير موجود' });
    const author = { id: announcement.author_id, role: announcement.author_role };
    if (req.currentUser.id !== author.id && !canManageTarget(req.currentUser, author)) {
      return res.status(403).json({ error: 'لا يمكنك حذف إعلان رتبة مساوية أو أعلى منك' });
    }
    await run('DELETE FROM announcements WHERE id=?', [announcement.id]);
    await writeAdminLog(req.currentUser, 'announcement_deleted', null, `announcement=${announcement.id}`);
    res.json({ ok: true });
  });

  router.get('/api/community/events', authMiddleware, async (_req, res) => {
    res.json({
      events: await all(
        `SELECT e.id,e.created_by,e.title,e.description,e.starts_at,e.created_at,u.name AS author_name,u.role AS author_role
         FROM community_events e JOIN users u ON u.id=e.created_by
         ORDER BY COALESCE(e.starts_at,e.created_at) DESC LIMIT 100`,
      ),
    });
  });

  router.post('/api/community/events', authMiddleware, requireRank(6), async (req, res) => {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const startsAt = req.body.startsAt ? new Date(req.body.startsAt) : null;
    if (title.length < 2 || title.length > 100 || description.length > 3000 ||
        (startsAt && Number.isNaN(startsAt.getTime()))) {
      return res.status(400).json({ error: 'بيانات الفعالية غير صالحة' });
    }
    const result = await run(
      'INSERT INTO community_events(created_by,title,description,starts_at,created_at) VALUES(?,?,?,?,?)',
      [req.userId, title, description, startsAt?.toISOString() || null, now()],
    );
    await writeAdminLog(req.currentUser, 'community_event_created', null, `event=${result.id}`);
    res.status(201).json({
      id: result.id,
      title,
      description,
      starts_at: startsAt?.toISOString() || null,
      startsAt: startsAt?.toISOString() || null,
      created_by: req.userId,
    });
  });

  router.delete('/api/community/events/:eventId', authMiddleware, requireRank(6), async (req, res) => {
    const event = await get(
      'SELECT e.*,u.role AS author_role,u.id AS author_id FROM community_events e JOIN users u ON u.id=e.created_by WHERE e.id=?',
      [Number(req.params.eventId)],
    );
    if (!event) return res.status(404).json({ error: 'الفعالية غير موجودة' });
    if (req.currentUser.id !== event.author_id &&
        !canManageTarget(req.currentUser, { id: event.author_id, role: event.author_role })) {
      return res.status(403).json({ error: 'لا يمكنك حذف فعالية رتبة مساوية أو أعلى منك' });
    }
    await run('DELETE FROM community_events WHERE id=?', [event.id]);
    await writeAdminLog(req.currentUser, 'community_event_deleted', null, `event=${event.id}`);
    res.json({ ok: true });
  });

  router.delete('/api/admin/messages/:messageId', authMiddleware, requireRank(3), async (req, res) => {
    const message = await get(
      `SELECT m.*,u.id AS sender_user_id,u.role AS sender_role,u.email AS sender_email
       FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?`,
      [Number(req.params.messageId)],
    );
    if (!message) return res.status(404).json({ error: 'الرسالة غير موجودة' });
    if (message.is_deleted) return res.status(409).json({ error: 'الرسالة محذوفة بالفعل' });
    const sender = { id: message.sender_user_id, role: message.sender_role, email: message.sender_email };
    if (!canManageTarget(req.currentUser, sender) || sender.email.toLowerCase() === FOUNDER_EMAIL) {
      return res.status(403).json({ error: 'لا يجوز حذف رسالة شخص برتبة مساوية أو أعلى منك' });
    }
    const fileUrl = message.file_url;
    const update = await run(
      "UPDATE messages SET text='تم حذف هذه الرسالة',file_url=NULL,file_name=NULL,file_type=NULL,is_deleted=1 WHERE id=? AND is_deleted=0",
      [message.id],
    );
    if (update.changes === 0) return res.status(409).json({ error: 'الرسالة محذوفة بالفعل' });
    if (fileUrl?.startsWith('/uploads/')) {
      const references = await get('SELECT COUNT(*) AS count FROM messages WHERE file_url=?', [fileUrl]);
      if (references.count === 0) safeUnlinkUpload(fileUrl);
    }
    await writeAdminLog(req.currentUser, 'message_deleted', sender, `message=${message.id}; chat=${message.chat_id}`);
    io.to(`chat:${message.chat_id}`).emit('message_removed', { messageId: message.id });
    res.json({ ok: true });
  });

  return router;
}

module.exports = createAdminRouter;
