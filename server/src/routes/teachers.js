const express = require('express');
const jwt = require('jsonwebtoken');
const { all, get, run } = require('../db');
const { authMiddleware } = require('../middleware');
const { jwtSecret } = require('../config');
const {
  EDUCATION_STAGES, EDUCATION_TRACKS, isFounderOrAdmin, isApprovedTeacher,
  normalizeOfferings, provisionTeacherCommunities, saveTeacherOfferings,
} = require('../education');
const { now, signUploadUrl } = require('../utils');

async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return next();
  let payload;
  try {
    payload = jwt.verify(header.slice(7), jwtSecret);
  } catch (_error) {
    return next();
  }
  try {
    const userId = Number(payload.sub);
    const user = Number.isSafeInteger(userId)
      ? await get('SELECT id,is_active,account_status FROM users WHERE id=?', [userId])
      : null;
    if (user?.is_active && user.account_status !== 'suspended_attendance') {
      req.userId = userId;
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

function createTeachersRouter({ io } = {}) {
  const router = express.Router();

  router.get('/api/teachers/me/offerings', authMiddleware, async (req, res) => {
    if (!isApprovedTeacher(req.currentUser) && !isFounderOrAdmin(req.currentUser)) {
      return res.status(403).json({ error: 'بيانات عروض التدريس متاحة للمعلم المعتمد فقط' });
    }
    const offerings = await all(
      'SELECT stage,track,subject FROM teacher_offerings WHERE teacher_id=? ORDER BY stage,track,subject',
      [req.userId],
    );
    res.json({ offerings });
  });

  router.put('/api/teachers/me/offerings', authMiddleware, async (req, res) => {
    if (!isApprovedTeacher(req.currentUser) && !isFounderOrAdmin(req.currentUser)) {
      return res.status(403).json({ error: 'تعديل عروض التدريس متاح للمعلم المعتمد فقط' });
    }
    const result = normalizeOfferings(req.body.offerings);
    if (result.error) return res.status(400).json({ error: result.error });
    await saveTeacherOfferings(req.userId, result.offerings);
    const communities = isApprovedTeacher(req.currentUser)
      ? await provisionTeacherCommunities(req.userId)
      : [];
    res.json({ offerings: result.offerings, createdCommunityIds: communities });
  });

  router.get('/api/teachers/discover', authMiddleware, async (req, res) => {
    const stage = String(req.query.stage || '');
    const track = String(req.query.track || '');
    const subject = String(req.query.subject || '').trim().slice(0, 60);
    const administrator = isFounderOrAdmin(req.currentUser);
    if (!isApprovedTeacher(req.currentUser) && !administrator) {
      return res.status(403).json({ error: 'قائمة الطلاب متاحة للمعلم المعتمد والإدارة' });
    }
    if ((stage && !EDUCATION_STAGES.includes(stage)) ||
        (track && !EDUCATION_TRACKS.includes(track))) {
      return res.status(400).json({ error: 'مرشح المرحلة أو المسار غير صالح' });
    }
    const params = [];
    const filters = [
      "u.account_type='student'",
      'u.is_active=1',
      "u.account_status='active'",
      'u.email_verified=1',
    ];
    if (!administrator) {
      filters.push('o.teacher_id=?');
      params.push(req.userId);
    }
    if (stage) {
      filters.push('u.education_stage=?');
      params.push(stage);
    }
    if (track) {
      filters.push('u.education_track=?');
      params.push(track);
    }
    if (subject) {
      filters.push('lower(o.subject)=lower(?)');
      params.push(subject);
    }
    const students = await all(
      `SELECT DISTINCT u.id,u.name,u.avatar_url,u.education_stage,u.education_track
       FROM users u JOIN teacher_offerings o
         ON o.stage=u.education_stage AND o.track=u.education_track
       WHERE ${filters.join(' AND ')}
       ORDER BY u.name LIMIT 200`,
      params,
    );
    if (administrator) {
      await run(
        `INSERT INTO audit_logs(actor_id,action,target_type,target_id,metadata_json,created_at)
         VALUES(?,?,?,?,?,?)`,
        [
          req.userId, 'founder_student_discovery', 'students', null,
          JSON.stringify({ stage: stage || null, track: track || null, subject: subject || null }),
          now(),
        ],
      );
    }
    res.json({
      students: students.map((student) => ({
        id: student.id,
        name: student.name,
        avatarUrl: signUploadUrl(student.avatar_url),
        stage: student.education_stage,
        track: student.education_track,
      })),
    });
  });

  router.get('/api/teachers/leaderboard', optionalAuth, async (req, res) => {
    const stage = String(req.query.stage || '');
    const track = String(req.query.track || '');
    const subject = String(req.query.subject || '').trim().slice(0, 60);
    if ((stage && !EDUCATION_STAGES.includes(stage)) ||
        (track && !EDUCATION_TRACKS.includes(track))) {
      return res.status(400).json({ error: 'مرشح المرحلة أو المسار غير صالح' });
    }
    const filters = [
      "u.account_type='teacher'",
      "u.teacher_approval_status='approved'",
      "u.role='teacher'",
      'u.is_active=1',
    ];
    const params = [req.userId || 0];
    if (stage) { filters.push('o.stage=?'); params.push(stage); }
    if (track) { filters.push('o.track=?'); params.push(track); }
    if (subject) { filters.push('lower(o.subject)=lower(?)'); params.push(subject); }
    const rows = await all(
      `SELECT u.id,u.name,u.avatar_url,o.stage,o.track,o.subject,
        c.id AS community_id,c.name AS community_name,
        EXISTS(SELECT 1 FROM community_members cm
          WHERE cm.community_id=c.id AND cm.user_id=? AND cm.status='active') AS room_member,
        (SELECT COUNT(DISTINCT cm.user_id) FROM communities c
         JOIN community_members cm ON cm.community_id=c.id AND cm.status='active'
         WHERE c.owner_teacher_id=u.id AND cm.user_id!=u.id) AS active_students,
        (SELECT COUNT(*) FROM community_questions q JOIN communities c ON c.id=q.community_id
         WHERE c.owner_teacher_id=u.id) AS question_count,
        (SELECT COUNT(DISTINCT q.id) FROM community_questions q
         JOIN communities c ON c.id=q.community_id JOIN community_answers a ON a.question_id=q.id
         WHERE c.owner_teacher_id=u.id) AS answered_questions,
        (SELECT COUNT(*) FROM quizzes q JOIN communities c ON c.id=q.community_id
         WHERE c.owner_teacher_id=u.id AND q.status='published') AS quiz_count,
        (SELECT COUNT(*) FROM quiz_submissions s JOIN quizzes q ON q.id=s.quiz_id
         JOIN communities c ON c.id=q.community_id WHERE c.owner_teacher_id=u.id) AS quiz_submissions,
        (SELECT COUNT(*) FROM attendance_records a JOIN lectures l ON l.id=a.lecture_id
         JOIN communities c ON c.id=l.community_id
         WHERE c.owner_teacher_id=u.id AND a.status IN ('present','absent')) AS attendance_total,
        (SELECT COUNT(*) FROM attendance_records a JOIN lectures l ON l.id=a.lecture_id
         JOIN communities c ON c.id=l.community_id
         WHERE c.owner_teacher_id=u.id AND a.status='present') AS attendance_present
       FROM users u JOIN teacher_offerings o ON o.teacher_id=u.id
       LEFT JOIN communities c ON c.owner_teacher_id=u.id AND c.type='teacher_room'
         AND c.education_stage=o.stage AND c.track=o.track AND lower(c.subject)=lower(o.subject)
       WHERE ${filters.join(' AND ')}
       ORDER BY u.name,o.stage,o.track,o.subject LIMIT 500`,
      params,
    );
    const teachers = new Map();
    for (const row of rows) {
      const teacher = teachers.get(row.id) || {
        id: row.id,
        name: row.name,
        avatarUrl: signUploadUrl(row.avatar_url),
        rooms: [],
        offerings: [],
        activeStudents: Number(row.active_students || 0),
        questionCount: Number(row.question_count || 0),
        answeredQuestions: Number(row.answered_questions || 0),
        quizCount: Number(row.quiz_count || 0),
        quizSubmissions: Number(row.quiz_submissions || 0),
        attendanceTotal: Number(row.attendance_total || 0),
        attendancePresent: Number(row.attendance_present || 0),
      };
      teacher.offerings.push({ stage: row.stage, track: row.track, subject: row.subject });
      if (row.community_id && !teacher.rooms.some((room) => room.id === row.community_id)) {
        teacher.rooms.push({
          id: row.community_id,
          name: row.community_name,
          stage: row.stage,
          track: row.track,
          subject: row.subject,
          isMember: Boolean(row.room_member),
        });
      }
      teachers.set(row.id, teacher);
    }
    const leaderboard = [...teachers.values()].map((teacher) => {
      const responseRate = teacher.questionCount
        ? teacher.answeredQuestions / teacher.questionCount : 0;
      const quizEngagement = teacher.quizCount
        ? Math.min(1, teacher.quizSubmissions / Math.max(teacher.activeStudents * teacher.quizCount, 1))
        : 0;
      const attendanceEngagement = teacher.attendanceTotal
        ? teacher.attendancePresent / teacher.attendanceTotal : 0;
      const studentScore = Math.min(40, teacher.activeStudents * 0.8);
      const responseScore = responseRate * 35;
      const quizScore = quizEngagement * 15;
      const attendanceScore = attendanceEngagement * 10;
      return {
        ...teacher,
        score: Math.round((studentScore + responseScore + quizScore + attendanceScore) * 10) / 10,
        scoreBreakdown: {
          activeStudents: Math.round(studentScore * 10) / 10,
          responseRate: Math.round(responseScore * 10) / 10,
          quizEngagement: Math.round(quizScore * 10) / 10,
          attendanceEngagement: Math.round(attendanceScore * 10) / 10,
        },
      };
    }).sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
    res.json({ teachers: leaderboard });
  });

  router.get('/api/teachers/me/communities', authMiddleware, async (req, res) => {
    if (!isApprovedTeacher(req.currentUser) && !isFounderOrAdmin(req.currentUser)) {
      return res.status(403).json({ error: 'قائمة المجتمعات متاحة للمعلم المعتمد والإدارة' });
    }
    if (isApprovedTeacher(req.currentUser)) {
      await provisionTeacherCommunities(req.userId);
    }
    const communities = await all(
      `SELECT c.*, (SELECT COUNT(*) FROM community_members cm
       WHERE cm.community_id=c.id AND cm.status='active' AND cm.user_id!=c.owner_teacher_id) AS student_count
       FROM communities c WHERE c.owner_teacher_id=? ORDER BY c.education_stage,c.track,c.subject`,
      [req.userId],
    );
    res.json({ communities });
  });

  router.post('/api/communities/:communityId/invites', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const studentId = Number(req.body.studentId);
    const community = await get('SELECT * FROM communities WHERE id=?', [communityId]);
    if (!community) return res.status(404).json({ error: 'المجتمع غير موجود' });
    const isOwner = Number(community.owner_teacher_id) === Number(req.userId);
    if ((!isOwner || !isApprovedTeacher(req.currentUser)) &&
        !isFounderOrAdmin(req.currentUser)) {
      return res.status(403).json({ error: 'إرسال الدعوات متاح لمالك المجتمع والإدارة فقط' });
    }
    const student = await get(
      `SELECT * FROM users WHERE id=? AND account_type='student' AND is_active=1
       AND account_status='active' AND education_stage=? AND education_track=?`,
      [studentId, community.education_stage, community.track],
    );
    if (!student) return res.status(400).json({ error: 'الطالب لا يطابق مرحلة ومسار المجتمع' });
    const createdAt = now();
    await run(
      `INSERT INTO community_invites(community_id,teacher_id,student_id,status,created_at)
       VALUES(?,?,?,'pending',?)
       ON CONFLICT(community_id,student_id) DO UPDATE SET
         teacher_id=excluded.teacher_id,status='pending',created_at=excluded.created_at,
         responded_at=NULL`,
      [communityId, community.owner_teacher_id || req.userId, studentId, createdAt],
    );
    io?.to(String(studentId)).emit('community_invite', { communityId, communityName: community.name });
    res.status(201).json({ ok: true, status: 'pending' });
  });

  router.get('/api/communities/invites/mine', authMiddleware, async (req, res) => {
    const invites = await all(
      `SELECT i.*,c.name AS community_name,c.education_stage,c.track,c.subject,
        u.name AS student_name,t.name AS teacher_name
       FROM community_invites i JOIN communities c ON c.id=i.community_id
       JOIN users u ON u.id=i.student_id JOIN users t ON t.id=i.teacher_id
       WHERE i.student_id=? OR i.teacher_id=? ORDER BY i.created_at DESC LIMIT 100`,
      [req.userId, req.userId],
    );
    res.json({ invites });
  });

  router.post('/api/communities/invites/:inviteId/respond', authMiddleware, async (req, res) => {
    const inviteId = Number(req.params.inviteId);
    const decision = String(req.body.decision || '');
    if (!Number.isSafeInteger(inviteId) || !['accepted', 'declined'].includes(decision)) {
      return res.status(400).json({ error: 'الرد على الدعوة غير صالح' });
    }
    const invite = await get(
      `SELECT i.*,c.education_stage,c.track FROM community_invites i
       JOIN communities c ON c.id=i.community_id
       WHERE i.id=? AND i.student_id=? AND i.status='pending'`,
      [inviteId, req.userId],
    );
    if (!invite) return res.status(404).json({ error: 'الدعوة غير موجودة أو تمت الإجابة عنها' });
    if (decision === 'accepted' &&
        (req.currentUser.account_type !== 'student' ||
          req.currentUser.education_stage !== invite.education_stage ||
          req.currentUser.education_track !== invite.track)) {
      return res.status(403).json({ error: 'هذه الدعوة غير مطابقة لمرحلتك ومسارك' });
    }
    await run('BEGIN IMMEDIATE');
    try {
      await run(
        'UPDATE community_invites SET status=?,responded_at=? WHERE id=? AND status=?',
        [decision, now(), inviteId, 'pending'],
      );
      if (decision === 'accepted') {
        await run(
          `INSERT OR REPLACE INTO community_members(community_id,user_id,role,joined_at,status)
           VALUES(?,?,'member',?,'active')`,
          [invite.community_id, req.userId, now()],
        );
      }
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
    res.json({ ok: true, status: decision });
  });

  router.get('/api/teachers/me/roster', authMiddleware, async (req, res) => {
    if (!isApprovedTeacher(req.currentUser) && !isFounderOrAdmin(req.currentUser)) {
      return res.status(403).json({ error: 'قائمة الطلاب متاحة للمعلم المعتمد والإدارة' });
    }
    const students = await all(
      `SELECT DISTINCT u.id,u.name,u.avatar_url,u.education_stage,u.education_track,c.id AS community_id,
        c.name AS community_name,cm.joined_at
       FROM communities c JOIN community_members cm ON cm.community_id=c.id
       JOIN users u ON u.id=cm.user_id
       WHERE c.owner_teacher_id=? AND cm.status='active' AND u.account_type='student'
       ORDER BY c.name,u.name`,
      [req.userId],
    );
    res.json({ students: students.map((student) => ({
      ...student,
      avatar_url: undefined,
      avatarUrl: signUploadUrl(student.avatar_url),
    })) });
  });

  return router;
}

module.exports = createTeachersRouter;
