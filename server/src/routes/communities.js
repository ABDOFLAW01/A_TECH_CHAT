const express = require('express');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { roleLevel } = require('../roles');
const { now, signUploadUrl } = require('../utils');
const {
  canAccessChat, canViewAllStages, isApprovedTeacher, provisionTeacherCommunities,
} = require('../education');

const router = express.Router();

router.get('/api/communities', authMiddleware, async (req, res) => {
  if (isApprovedTeacher(req.currentUser)) {
    await provisionTeacherCommunities(req.userId);
  }
  const rows = await all(
    `SELECT c.*, u.name AS creator_name,
       (SELECT COUNT(*) FROM community_members cm WHERE cm.community_id=c.id) AS member_count,
       (SELECT COUNT(*) FROM community_chats cc WHERE cc.community_id=c.id) AS chat_count,
       EXISTS(SELECT 1 FROM community_members cm WHERE cm.community_id=c.id
              AND cm.user_id=? AND cm.status='active') AS is_member,
       (SELECT cm.role FROM community_members cm WHERE cm.community_id=c.id
        AND cm.user_id=? AND cm.status='active') AS my_role
     FROM communities c
     JOIN users u ON u.id=c.created_by
     WHERE (c.visibility!='invite' AND (?=1 OR
            (c.education_stage=? AND c.education_track=?)))
        OR EXISTS(SELECT 1 FROM community_members cm
                  WHERE cm.community_id=c.id AND cm.user_id=? AND cm.status='active')
        OR c.owner_teacher_id=?
        OR ?=1
     ORDER BY c.id DESC LIMIT 100`,
    [
      req.userId,
      req.userId,
      canViewAllStages(req.currentUser) ? 1 : 0,
      req.currentUser.education_stage || '',
      req.currentUser.education_track || 'general',
      req.userId,
      req.userId,
      roleLevel(req.currentUser.role) >= 3 && !req.currentUser.role_frozen ? 1 : 0,
    ],
  );
  res.json({
    communities: rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description || '',
      avatarUrl: signUploadUrl(row.avatar_url),
      createdBy: row.created_by,
      stage: row.education_stage,
      track: row.track,
      subject: row.subject,
      visibility: row.visibility,
      type: row.type,
      ownerTeacherId: row.owner_teacher_id,
      creatorName: row.creator_name,
      memberCount: Number(row.member_count || 0),
      chatCount: Number(row.chat_count || 0),
      isMember: Boolean(row.is_member),
      myRole: row.my_role || null,
      createdAt: row.created_at,
    })),
  });
});

router.post('/api/communities', authMiddleware, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const rawChatIds = Array.isArray(req.body.chatIds) ? req.body.chatIds : [];
  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: 'اسم المجتمع يجب أن يكون بين حرفين و80 حرفًا' });
  }
  if (description.length > 500) {
    return res.status(400).json({ error: 'وصف المجتمع لا يتجاوز 500 حرف' });
  }
  const createdAt = now();
  const result = await run(
    'INSERT INTO communities(name,description,education_stage,created_by,created_at) VALUES(?,?,?,?,?)',
    [name, description, req.currentUser.education_stage || '', req.userId, createdAt],
  );
  await run(
    'INSERT INTO community_members(community_id,user_id,role,joined_at) VALUES(?,?,?,?)',
    [result.id, req.userId, 'admin', createdAt],
  );
  for (const rawChatId of rawChatIds) {
    const chatId = Number(rawChatId);
    if (!Number.isSafeInteger(chatId) || chatId <= 0) continue;
    const chat = await get("SELECT id FROM chats WHERE id=? AND type='group'", [chatId]);
    const member = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    if (chat && member) {
      await run('INSERT OR IGNORE INTO community_chats(community_id,chat_id) VALUES(?,?)', [result.id, chatId]);
    }
  }
  res.status(201).json({
    community: {
      id: result.id,
      name,
      description,
      createdBy: req.userId,
      creatorName: req.currentUser.name,
      memberCount: 1,
      chatCount: rawChatIds.length,
      isMember: true,
      myRole: 'admin',
      createdAt,
    },
  });
});

router.get('/api/communities/:communityId', authMiddleware, async (req, res) => {
  const communityId = Number(req.params.communityId);
  const community = await get(
    `SELECT c.*, u.name AS creator_name
     FROM communities c JOIN users u ON u.id=c.created_by WHERE c.id=?`,
    [communityId],
  );
  if (!community) return res.status(404).json({ error: 'المجتمع غير موجود' });
  const memberAccess = await get(
    `SELECT 1 FROM community_members WHERE community_id=? AND user_id=? AND status='active'`,
    [communityId, req.userId],
  );
  const ownerAccess = Number(community.owner_teacher_id) === Number(req.userId);
  const adminAccess = roleLevel(req.currentUser.role) >= 3 && !req.currentUser.role_frozen;
  const stageOverride = community.education_stage !== req.currentUser.education_stage ||
    community.education_track !== (req.currentUser.education_track || 'general');
  if (adminAccess && (stageOverride || community.visibility === 'invite')) {
    await run(
      `INSERT INTO audit_logs(actor_id,action,target_type,target_id,metadata_json,created_at)
       VALUES(?,?,?,?,?,?)`,
      [
        req.userId,
        req.currentUser.role === 'founder' || req.currentUser.role === 'founder_assistant'
          ? 'founder_community_access' : 'admin_community_access',
        'community',
        communityId,
        JSON.stringify({
          stage: community.education_stage,
          track: community.education_track,
          visibility: community.visibility,
        }),
        now(),
      ],
    );
  }
  if (community.visibility === 'invite' && !memberAccess && !ownerAccess && !adminAccess) {
    return res.status(404).json({ error: 'المجتمع غير موجود' });
  }
  if (!adminAccess &&
      stageOverride &&
      !memberAccess && !ownerAccess) {
    return res.status(404).json({ error: 'المجتمع غير موجود' });
  }

  const members = await all(
    `SELECT u.id,u.name,u.avatar_url,u.is_online,u.account_type,u.education_stage,u.education_track,
       u.teacher_approval_status,u.role,cm.role AS community_role,cm.joined_at
     FROM community_members cm JOIN users u ON u.id=cm.user_id
     WHERE cm.community_id=? AND cm.status='active'
     ORDER BY cm.role='admin' DESC, cm.joined_at ASC`,
    [communityId],
  );
  const chats = await all(
    `SELECT c.id,c.name,c.type,c.created_at,
       (SELECT COUNT(*) FROM chat_members cm WHERE cm.chat_id=c.id) AS member_count
     FROM community_chats cc JOIN chats c ON c.id=cc.chat_id
     WHERE cc.community_id=? ORDER BY c.id DESC`,
    [communityId],
  );
  const visibleMembers = members.filter((member) => canViewAllStages(req.currentUser) ||
    (member.account_type === 'teacher' && member.teacher_approval_status === 'approved' &&
      member.role === 'teacher') ||
    (member.account_type === 'student' &&
    member.education_stage === req.currentUser.education_stage &&
    member.education_track === (req.currentUser.education_track || 'general')));
  const visibleChats = await Promise.all(chats.map(async (chat) =>
    (await canAccessChat(req.currentUser, chat.id)) ? chat : null));
  res.json({
    community: {
      id: community.id,
      name: community.name,
      description: community.description || '',
      avatarUrl: signUploadUrl(community.avatar_url),
      createdBy: community.created_by,
      stage: community.education_stage,
      track: community.track,
      subject: community.subject,
      type: community.type,
      ownerTeacherId: community.owner_teacher_id,
      creatorName: community.creator_name,
      createdAt: community.created_at,
    },
    members: visibleMembers.map((member) => ({
      id: member.id,
      name: member.name,
      avatarUrl: signUploadUrl(member.avatar_url),
      isOnline: Boolean(member.is_online),
      role: member.community_role,
      joinedAt: member.joined_at,
    })),
    chats: visibleChats.filter(Boolean),
  });
});

router.patch('/api/communities/:communityId', authMiddleware, async (req, res) => {
  const communityId = Number(req.params.communityId);
  const community = await get('SELECT * FROM communities WHERE id=?', [communityId]);
  if (!community) return res.status(404).json({ error: 'المجتمع غير موجود' });
  const owner = Number(community.owner_teacher_id) === Number(req.userId) &&
    isApprovedTeacher(req.currentUser);
  const administrator = roleLevel(req.currentUser.role) >= 3 && !req.currentUser.role_frozen;
  if (community.type !== 'teacher_room' || (!owner && !administrator)) {
    return res.status(403).json({ error: 'تعديل غرفة المدرس متاح لمالكها أو الإدارة فقط' });
  }
  const name = req.body.name === undefined ? community.name : String(req.body.name).trim();
  const description = req.body.description === undefined
    ? community.description : String(req.body.description).trim();
  if (name.length < 2 || name.length > 80 || description.length > 500) {
    return res.status(400).json({ error: 'اسم الغرفة يجب أن يكون 2-80 حرفًا والوصف 500 حرف كحد أقصى' });
  }
  await run('UPDATE communities SET name=?,description=? WHERE id=?', [
    name, description, communityId,
  ]);
  res.json({ ok: true, community: { id: communityId, name, description } });
});

router.post('/api/communities/:communityId/join', authMiddleware, async (req, res) => {
  const communityId = Number(req.params.communityId);
  const community = await get('SELECT id,education_stage FROM communities WHERE id=?', [communityId]);
  if (!community) return res.status(404).json({ error: 'المجتمع غير موجود' });
  const fullCommunity = await get('SELECT * FROM communities WHERE id=?', [communityId]);
  if (fullCommunity.visibility === 'invite' || (!canViewAllStages(req.currentUser) &&
      (community.education_stage !== req.currentUser.education_stage ||
       fullCommunity.education_track !== (req.currentUser.education_track || 'general')))) {
    return res.status(404).json({ error: 'المجتمع غير موجود' });
  }
  await run(
    `INSERT OR IGNORE INTO community_members(community_id,user_id,role,joined_at,status)
     VALUES(?,?,?,?,'active')`,
    [communityId, req.userId, 'member', now()],
  );
  res.json({ ok: true });
});

router.post('/api/communities/:communityId/chats', authMiddleware, async (req, res) => {
  const communityId = Number(req.params.communityId);
  const membership = await get(
    'SELECT role FROM community_members WHERE community_id=? AND user_id=?',
    [communityId, req.userId],
  );
  if (!membership || membership.role !== 'admin') {
    return res.status(403).json({ error: 'إضافة مجموعات للمجتمع متاحة لمشرفي المجتمع فقط' });
  }

  let chatId = req.body.chatId ? Number(req.body.chatId) : null;
  if (chatId) {
    const chat = await get("SELECT id FROM chats WHERE id=? AND type='group'", [chatId]);
    const isChatMember = await get('SELECT 1 FROM chat_members WHERE chat_id=? AND user_id=?', [chatId, req.userId]);
    if (!chat || !isChatMember || !(await canAccessChat(req.currentUser, chatId))) {
      return res.status(400).json({ error: 'اختر مجموعة صالحة أنت عضو فيها' });
    }
  } else {
    const groupName = String(req.body.name || '').trim();
    if (groupName.length < 2 || groupName.length > 80) {
      return res.status(400).json({ error: 'اسم المجموعة يجب أن يكون بين حرفين و80 حرفًا' });
    }
    const createdAt = now();
    const created = await run(
      'INSERT INTO chats(type,name,created_by,created_at) VALUES(?,?,?,?)',
      ['group', groupName, req.userId, createdAt],
    );
    chatId = created.id;
    await run(
      'INSERT INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?)',
      [chatId, req.userId, 'admin', createdAt],
    );
  }
  await run(
    'INSERT OR IGNORE INTO community_chats(community_id,chat_id) VALUES(?,?)',
    [communityId, chatId],
  );
  const chat = await get('SELECT * FROM chats WHERE id=?', [chatId]);
  res.status(201).json({ chat });
});

router.delete('/api/communities/:communityId', authMiddleware, async (req, res) => {
  const communityId = Number(req.params.communityId);
  const community = await get('SELECT * FROM communities WHERE id=?', [communityId]);
  if (!community) return res.status(404).json({ error: 'المجتمع غير موجود' });
  const isOwner = community.created_by === req.userId;
  const isStaff = roleLevel(req.currentUser.role) >= 5 && !req.currentUser.role_frozen;
  if (!isOwner && !isStaff) {
    return res.status(403).json({ error: 'لا يمكنك حذف هذا المجتمع' });
  }
  await run('DELETE FROM communities WHERE id=?', [communityId]);
  res.json({ ok: true });
});

module.exports = router;
