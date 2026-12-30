const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { all, get, run } = require('../db');
const { authMiddleware, writeAdminLog } = require('../middleware');
const { jwtSecret } = require('../config');
const { isApprovedTeacher, isFounderOrAdmin } = require('../education');
const { now, signUploadUrl } = require('../utils');
const { sendWhatsAppTemplate } = require('../whatsapp');

function createTeachingRouter({ io } = {}) {
  const router = express.Router();

  async function auditOverride(req, action, targetType, targetId, metadata = {}) {
    if (!isFounderOrAdmin(req.currentUser)) return;
    await run(
      `INSERT INTO audit_logs(actor_id,action,target_type,target_id,metadata_json,created_at)
       VALUES(?,?,?,?,?,?)`,
      [req.userId, action, targetType, String(targetId ?? ''), JSON.stringify(metadata), now()],
    );
  }

  async function getCommunityAccess(req, communityId) {
    const community = await get('SELECT * FROM communities WHERE id=?', [communityId]);
    if (!community) return { error: 'المجتمع غير موجود', status: 404 };
    const membership = await get(
      `SELECT role,status FROM community_members
       WHERE community_id=? AND user_id=? AND status='active'`,
      [communityId, req.userId],
    );
    const owner = Number(community.owner_teacher_id) === Number(req.userId);
    const administrator = isFounderOrAdmin(req.currentUser);
    if (!owner && !membership && !administrator) {
      return { error: 'الانضمام إلى هذا المجتمع مطلوب', status: 403 };
    }
    if (administrator && !owner && !membership) {
      await auditOverride(req, 'founder_community_access', 'community', communityId);
    }
    return { community, membership, owner, administrator };
  }

  router.get('/api/communities/:communityId/posts', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const posts = await all(
      `SELECT p.id,p.title,p.body,p.link_url,p.created_at,u.name AS teacher_name,
        a.file_name AS attachment_name,a.mime_type AS attachment_mime,a.storage_path AS attachment_path
       FROM community_posts p JOIN users u ON u.id=p.teacher_id
       LEFT JOIN attachments a ON a.id=p.attachment_id
       WHERE p.community_id=? ORDER BY p.created_at DESC,p.id DESC LIMIT 100`,
      [communityId],
    );
    res.json({
      posts: posts.map((post) => ({
        ...post,
        attachment_url: signUploadUrl(post.attachment_path),
        attachment_path: undefined,
      })),
    });
  });

  router.post('/api/communities/:communityId/posts', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if ((!canManageCommunity(req, access) || access.community.type !== 'teacher_room') &&
        !access.administrator) {
      return res.status(403).json({ error: 'النشر متاح لمدرس الغرفة فقط' });
    }
    const title = String(req.body.title || '').trim().slice(0, 160);
    const body = String(req.body.body || '').trim().slice(0, 10000);
    const linkUrl = String(req.body.linkUrl || '').trim().slice(0, 2048);
    const attachmentId = String(req.body.attachmentId || '').trim() || null;
    if (title.length < 2 || (!body && !linkUrl && !attachmentId)) {
      return res.status(400).json({ error: 'أضف عنوانًا ومحتوى أو رابطًا أو ملفًا' });
    }
    if (linkUrl) {
      try {
        const parsed = new URL(linkUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
      } catch {
        return res.status(400).json({ error: 'الرابط يجب أن يبدأ بـ http أو https' });
      }
    }
    if (attachmentId) {
      const attachment = await get(
        `SELECT id FROM attachments
         WHERE id=? AND user_id=? AND community_id=? AND purpose='community_post' AND status='ready'
           AND NOT EXISTS (SELECT 1 FROM community_posts WHERE attachment_id=attachments.id)`,
        [attachmentId, req.userId, communityId],
      );
      if (!attachment) return res.status(400).json({ error: 'الملف المرفق غير جاهز أو غير متاح' });
    }
    const post = await run(
      `INSERT INTO community_posts(
        community_id,teacher_id,title,body,link_url,attachment_id,created_at
      ) VALUES(?,?,?,?,?,?,?)`,
      [communityId, req.userId, title, body, linkUrl, attachmentId, now()],
    );
    if (attachmentId) {
      await run('UPDATE attachments SET message_id=?,updated_at=? WHERE id=?', [
        String(post.id), now(), attachmentId,
      ]);
    }
    io?.to(`community:${communityId}`).emit('community_post', { communityId, postId: post.id });
    res.status(201).json({ id: post.id });
  });

  function canManageCommunity(req, access) {
    return access.owner && isApprovedTeacher(req.currentUser) || access.administrator;
  }

  async function sendAbsenceNotice(user, parentPhone, strike) {
    const message = strike >= 3
      ? 'غياب للمحاضرة الثالثة؛ جُمّد حساب الطالب مؤقتًا ويمكن طلب المراجعة.'
      : `تنبيه: تم تسجيل غياب الطالب عن المحاضرة رقم ${strike}.`;
    const phones = [...new Set([user.student_phone_e164, parentPhone].filter(Boolean))];
    let deliveryStatus = 'sent';
    for (const phone of phones) {
      let result;
      try {
        result = await sendWhatsAppTemplate(phone, 'a_tech_chat_absence_warning', [
          user.name,
          String(strike),
          message,
        ]);
      } catch (error) {
        console.error('WhatsApp attendance notice failed', { studentId: user.id, error: error.message });
        result = { status: 'fallback_queued' };
      }
      if (result.status !== 'sent' && result.status !== 'mock_sent') {
        deliveryStatus = 'fallback_queued';
        await run(
          `INSERT INTO whatsapp_delivery_queue(user_id,phone_e164,message_text,status,created_at)
           VALUES(?,?,?,'pending',?)`,
          [user.id, phone, message, now()],
        );
      }
    }
    return deliveryStatus;
  }

  router.get('/api/communities/:communityId/questions', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const questions = await all(
      `SELECT q.*,u.name AS student_name,a.file_name AS attachment_name,
        a.storage_path AS attachment_path,
        (SELECT a.body FROM community_answers a WHERE a.id=q.pinned_answer_id) AS pinned_answer
       FROM community_questions q JOIN users u ON u.id=q.student_id
       LEFT JOIN attachments a ON a.id=q.attachment_id
       WHERE q.community_id=? ORDER BY q.created_at DESC LIMIT 100`,
      [communityId],
    );
    const answers = questions.length
      ? await all(
        `SELECT a.id,a.question_id,a.teacher_id,a.body,a.created_at,u.name AS teacher_name
         FROM community_answers a JOIN users u ON u.id=a.teacher_id
         WHERE a.question_id IN (${questions.map(() => '?').join(',')})
         ORDER BY a.created_at ASC`,
        questions.map((question) => question.id),
      )
      : [];
    const answersByQuestion = new Map();
    for (const answer of answers) {
      const current = answersByQuestion.get(answer.question_id) || [];
      current.push(answer);
      answersByQuestion.set(answer.question_id, current);
    }
    res.json({
      questions: questions.map((question) => ({
        ...question,
        attachment_url: question.attachment_path ? signUploadUrl(question.attachment_path) : null,
        answers: answersByQuestion.get(question.id) || [],
      })),
    });
  });

  router.post('/api/communities/:communityId/questions', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const title = String(req.body.title || '').trim().slice(0, 160);
    const body = String(req.body.body || '').trim().slice(0, 10000);
    const subject = String(req.body.subject || access.community.subject || '').trim().slice(0, 60);
    const attachmentId = String(req.body.attachmentId || '').trim() || null;
    if (req.currentUser.account_type !== 'student' || title.length < 2 || body.length < 2 ||
        (access.community.subject && subject.toLowerCase() !== access.community.subject.toLowerCase())) {
      return res.status(400).json({ error: 'السؤال غير صالح أو لا يطابق مادة المجتمع' });
    }
    if (attachmentId) {
      const attachment = await get(
        `SELECT id FROM attachments WHERE id=? AND user_id=? AND community_id=?
         AND purpose='community_question' AND status='ready'`,
        [attachmentId, req.userId, communityId],
      );
      if (!attachment) return res.status(400).json({ error: 'المرفق غير جاهز أو لا ينتمي لهذا المجتمع' });
    }
    const result = await run(
      `INSERT INTO community_questions(community_id,student_id,subject,title,body,created_at)
       VALUES(?,?,?,?,?,?)`,
      [communityId, req.userId, subject, title, body, now()],
    );
    if (attachmentId) {
      await run('UPDATE community_questions SET attachment_id=? WHERE id=?', [attachmentId, result.id]);
      await run('UPDATE attachments SET message_id=? WHERE id=?', [String(result.id), attachmentId]);
    }
    io?.to(`community:${communityId}`).emit('community_question', {
      id: result.id, communityId, title, subject,
    });
    res.status(201).json({ id: result.id });
  });

  router.post('/api/community-questions/:questionId/answers', authMiddleware, async (req, res) => {
    const questionId = Number(req.params.questionId);
    const question = await get(
      `SELECT q.*,c.owner_teacher_id FROM community_questions q
       JOIN communities c ON c.id=q.community_id WHERE q.id=?`,
      [questionId],
    );
    if (!question) return res.status(404).json({ error: 'السؤال غير موجود' });
    const access = await getCommunityAccess(req, question.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'إجابة السؤال متاحة لمعلم المجتمع فقط' });
    }
    const body = String(req.body.body || '').trim().slice(0, 10000);
    if (body.length < 2) return res.status(400).json({ error: 'اكتب إجابة صالحة' });
    const answer = await run(
      'INSERT INTO community_answers(question_id,teacher_id,body,created_at) VALUES(?,?,?,?)',
      [questionId, req.userId, body, now()],
    );
    res.status(201).json({ id: answer.id });
  });

  router.post('/api/community-questions/:questionId/pin/:answerId', authMiddleware, async (req, res) => {
    const questionId = Number(req.params.questionId);
    const answerId = Number(req.params.answerId);
    const question = await get(
      'SELECT id,community_id FROM community_questions WHERE id=?',
      [questionId],
    );
    if (!question) return res.status(404).json({ error: 'السؤال غير موجود' });
    const access = await getCommunityAccess(req, question.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'تثبيت الإجابة متاح لمعلم المجتمع فقط' });
    }
    const answer = await get(
      'SELECT id FROM community_answers WHERE id=? AND question_id=?',
      [answerId, questionId],
    );
    if (!answer) return res.status(404).json({ error: 'الإجابة غير موجودة' });
    await run('UPDATE community_questions SET pinned_answer_id=? WHERE id=?', [answerId, questionId]);
    res.json({ ok: true });
  });

  router.get('/api/communities/:communityId/quizzes', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const quizzes = await all(
      `SELECT q.id,q.title,q.status,q.created_at,
        (SELECT COUNT(*) FROM quiz_questions qq WHERE qq.quiz_id=q.id) AS question_count,
        (SELECT score FROM quiz_submissions s WHERE s.quiz_id=q.id AND s.student_id=?) AS my_score
       FROM quizzes q WHERE q.community_id=? AND q.status!='draft'
       ORDER BY q.created_at DESC`,
      [req.userId, communityId],
    );
    res.json({ quizzes });
  });

  router.post('/api/communities/:communityId/quizzes', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'إنشاء الاختبارات متاح لمعلم المجتمع فقط' });
    }
    const title = String(req.body.title || '').trim().slice(0, 160);
    const questions = req.body.questions;
    if (title.length < 2 || !Array.isArray(questions) || !questions.length || questions.length > 50) {
      return res.status(400).json({ error: 'أدخل عنوانًا وأسئلة اختبار صالحة' });
    }
    const normalized = [];
    for (const question of questions) {
      const prompt = String(question?.prompt || '').trim().slice(0, 500);
      const options = Array.isArray(question?.options)
        ? question.options.map((option) => String(option).trim().slice(0, 200)) : [];
      const correctAnswer = Number(question?.correctAnswer);
      if (prompt.length < 2 || options.length < 2 || options.length > 6 ||
          options.some((option) => !option) || !Number.isInteger(correctAnswer) ||
          correctAnswer < 0 || correctAnswer >= options.length) {
        return res.status(400).json({ error: 'بيانات أحد الأسئلة غير صالحة' });
      }
      normalized.push({ prompt, options, correctAnswer });
    }
    await run('BEGIN IMMEDIATE');
    let quiz;
    try {
      quiz = await run(
        `INSERT INTO quizzes(community_id,teacher_id,title,status,created_at)
         VALUES(?,?,?,'published',?)`,
        [communityId, req.userId, title, now()],
      );
      for (const question of normalized) {
        await run(
          'INSERT INTO quiz_questions(quiz_id,prompt,options_json,correct_answer) VALUES(?,?,?,?)',
          [quiz.id, question.prompt, JSON.stringify(question.options), question.correctAnswer],
        );
      }
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
    res.status(201).json({ id: quiz.id });
  });

  router.get('/api/quizzes/:quizId', authMiddleware, async (req, res) => {
    const quizId = Number(req.params.quizId);
    const quiz = await get('SELECT * FROM quizzes WHERE id=? AND status!=?', [quizId, 'draft']);
    if (!quiz) return res.status(404).json({ error: 'الاختبار غير موجود' });
    const access = await getCommunityAccess(req, quiz.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const questions = await all(
      'SELECT id,prompt,options_json FROM quiz_questions WHERE quiz_id=? ORDER BY id',
      [quizId],
    );
    res.json({
      quiz: { id: quiz.id, title: quiz.title, status: quiz.status },
      questions: questions.map((question) => ({
        id: question.id,
        prompt: question.prompt,
        options: JSON.parse(question.options_json),
      })),
    });
  });

  router.post('/api/quizzes/:quizId/submissions', authMiddleware, async (req, res) => {
    const quizId = Number(req.params.quizId);
    const quiz = await get('SELECT * FROM quizzes WHERE id=? AND status=?', [quizId, 'published']);
    if (!quiz) return res.status(404).json({ error: 'الاختبار غير متاح' });
    const access = await getCommunityAccess(req, quiz.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (req.currentUser.account_type !== 'student') {
      return res.status(403).json({ error: 'تسليم الاختبار متاح للطلاب فقط' });
    }
    const questions = await all(
      'SELECT id,correct_answer FROM quiz_questions WHERE quiz_id=? ORDER BY id',
      [quizId],
    );
    const answers = req.body.answers;
    if (!Array.isArray(answers) || answers.length !== questions.length) {
      return res.status(400).json({ error: 'أرسل إجابة لكل سؤال' });
    }
    const byId = new Map(answers.map((answer) => [Number(answer.questionId), Number(answer.answer)]));
    if (questions.some((question) => !byId.has(question.id))) {
      return res.status(400).json({ error: 'إحدى إجابات الاختبار غير صالحة' });
    }
    const correct = questions.reduce(
      (count, question) => count + (byId.get(question.id) === question.correct_answer ? 1 : 0),
      0,
    );
    const score = Math.round((correct / Math.max(questions.length, 1)) * 100);
    try {
      await run(
        `INSERT INTO quiz_submissions(quiz_id,student_id,answers_json,score,submitted_at)
         VALUES(?,?,?,?,?)`,
        [quizId, req.userId, JSON.stringify([...byId]), score, now()],
      );
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT') {
        return res.status(409).json({ error: 'تم تسليم هذا الاختبار بالفعل' });
      }
      throw error;
    }
    res.status(201).json({ score, correct, total: questions.length });
  });

  router.get('/api/communities/:communityId/quiz-stats', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'إحصاءات الاختبارات متاحة لمعلم المجتمع فقط' });
    }
    const stats = await all(
      `SELECT q.id,q.title,COUNT(s.id) AS submissions,AVG(s.score) AS average_score
       FROM quizzes q LEFT JOIN quiz_submissions s ON s.quiz_id=q.id
       WHERE q.community_id=? GROUP BY q.id ORDER BY q.created_at DESC`,
      [communityId],
    );
    res.json({ stats });
  });

  router.post('/api/communities/:communityId/lectures', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'جدولة المحاضرة متاحة لمعلم المجتمع فقط' });
    }
    const title = String(req.body.title || '').trim().slice(0, 160);
    const startsAt = String(req.body.startsAt || '');
    if (title.length < 2 || !Number.isFinite(Date.parse(startsAt))) {
      return res.status(400).json({ error: 'عنوان أو موعد المحاضرة غير صالح' });
    }
    const result = await run(
      'INSERT INTO lectures(community_id,teacher_id,title,starts_at,created_at) VALUES(?,?,?,?,?)',
      [communityId, req.userId, title, new Date(startsAt).toISOString(), now()],
    );
    res.status(201).json({ id: result.id });
  });

  router.get('/api/communities/:communityId/lectures', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const lectures = await all(
      `SELECT id,community_id,teacher_id,title,starts_at,live_session_id,created_at
       FROM lectures WHERE community_id=? ORDER BY starts_at DESC LIMIT 100`,
      [communityId],
    );
    res.json({ lectures });
  });

  router.get('/api/communities/:communityId/live-sessions', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    const sessions = await all(
      `SELECT id,community_id,host_teacher_id,title,status,starts_at,created_at
       FROM live_sessions WHERE community_id=? ORDER BY created_at DESC LIMIT 50`,
      [communityId],
    );
    res.json({ sessions });
  });

  router.post('/api/communities/:communityId/live-sessions', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'إنشاء محاضرة مباشرة متاح لمعلم المجتمع فقط' });
    }
    const title = String(req.body.title || '').trim().slice(0, 160);
    const startsAt = String(req.body.startsAt || '');
    if (title.length < 2 || (startsAt && !Number.isFinite(Date.parse(startsAt)))) {
      return res.status(400).json({ error: 'عنوان أو موعد المحاضرة غير صالح' });
    }
    const roomTokenHash = crypto.randomBytes(32).toString('hex');
    const result = await run(
      `INSERT INTO live_sessions(
        community_id,host_teacher_id,title,room_token_hash,status,starts_at,created_at
      ) VALUES(?,?,?,?,'scheduled',?,?)`,
      [
        communityId, req.userId, title, roomTokenHash,
        startsAt ? new Date(startsAt).toISOString() : null, now(),
      ],
    );
    await run(
      `INSERT INTO lectures(community_id,teacher_id,title,starts_at,live_session_id,created_at)
       VALUES(?,?,?,?,?,?)`,
      [
        communityId, req.userId, title, startsAt ? new Date(startsAt).toISOString() : now(),
        result.id, now(),
      ],
    );
    res.status(201).json({ id: result.id, status: 'scheduled' });
  });

  router.patch('/api/live-sessions/:sessionId/status', authMiddleware, async (req, res) => {
    const sessionId = Number(req.params.sessionId);
    const status = String(req.body.status || '');
    if (!['live', 'ended'].includes(status)) {
      return res.status(400).json({ error: 'حالة البث غير صالحة' });
    }
    const session = await get('SELECT * FROM live_sessions WHERE id=?', [sessionId]);
    if (!session) return res.status(404).json({ error: 'المحاضرة غير موجودة' });
    const access = await getCommunityAccess(req, session.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access) || Number(session.host_teacher_id) !== Number(req.userId)) {
      return res.status(403).json({ error: 'تغيير حالة البث متاح للمعلم المضيف فقط' });
    }
    await run('UPDATE live_sessions SET status=? WHERE id=?', [status, sessionId]);
    res.json({ ok: true, status });
  });

  router.post('/api/live-sessions/:sessionId/join', authMiddleware, async (req, res) => {
    const sessionId = Number(req.params.sessionId);
    const session = await get('SELECT * FROM live_sessions WHERE id=?', [sessionId]);
    if (!session) return res.status(404).json({ error: 'المحاضرة غير موجودة' });
    const access = await getCommunityAccess(req, session.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (session.status === 'ended') return res.status(409).json({ error: 'انتهت المحاضرة المباشرة' });
    const roomToken = jwt.sign({
      sub: String(req.userId),
      liveSessionId: session.id,
      communityId: session.community_id,
    }, jwtSecret, { expiresIn: '4h' });
    res.json({
      token: roomToken,
      signaling: 'socket.io',
      room: `live:${session.id}`,
      session: {
        id: session.id,
        title: session.title,
        status: session.status,
        startsAt: session.starts_at,
      },
    });
  });

  router.put('/api/lectures/:lectureId/attendance', authMiddleware, async (req, res) => {
    const lectureId = Number(req.params.lectureId);
    const lecture = await get('SELECT * FROM lectures WHERE id=?', [lectureId]);
    if (!lecture) return res.status(404).json({ error: 'المحاضرة غير موجودة' });
    const access = await getCommunityAccess(req, lecture.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'تسجيل الحضور متاح لمعلم المجتمع فقط' });
    }
    const records = req.body.records;
    if (!Array.isArray(records) || !records.length || records.length > 500) {
      return res.status(400).json({ error: 'سجلات الحضور غير صالحة' });
    }
    await run('BEGIN IMMEDIATE');
    const resultRecords = [];
    try {
      for (const record of records) {
        const studentId = Number(record.userId);
        const status = String(record.status || '');
        if (!Number.isSafeInteger(studentId) || !['present', 'absent', 'excused'].includes(status)) {
          throw Object.assign(new Error('بيانات سجل حضور غير صالحة'), { status: 400 });
        }
        const member = await get(
          `SELECT u.* FROM community_members cm JOIN users u ON u.id=cm.user_id
           WHERE cm.community_id=? AND cm.user_id=? AND cm.status='active'
             AND u.account_type='student'`,
          [lecture.community_id, studentId],
        );
        if (!member) throw Object.assign(new Error('الطالب ليس عضوًا نشطًا في المجتمع'), { status: 403 });
        await run(
          `INSERT INTO attendance_records(lecture_id,student_id,status,marked_by,marked_at)
           VALUES(?,?,?,?,?) ON CONFLICT(lecture_id,student_id) DO UPDATE SET
           status=excluded.status,marked_by=excluded.marked_by,marked_at=excluded.marked_at`,
          [lectureId, studentId, status, req.userId, now()],
        );
        if (status === 'absent') {
          const strikes = await get(
            `SELECT COUNT(*) AS count FROM attendance_records a
             JOIN lectures l ON l.id=a.lecture_id
             WHERE a.student_id=? AND a.status='absent' AND l.community_id=?`,
            [studentId, lecture.community_id],
          );
          const strikeLevel = Math.min(3, Number(strikes.count || 0));
          const whatsappStatus = await sendAbsenceNotice(member, member.parent_phone_e164, strikeLevel);
          await run(
            `INSERT INTO absence_escalations(
              lecture_id,student_id,strike_level,whatsapp_status,notified_parent_at,created_at
            ) VALUES(?,?,?,?,?,?)
            ON CONFLICT(lecture_id,student_id) DO UPDATE SET
              strike_level=excluded.strike_level,whatsapp_status=excluded.whatsapp_status,
              notified_parent_at=excluded.notified_parent_at`,
            [lectureId, studentId, strikeLevel, whatsappStatus, now(), now()],
          );
          if (strikeLevel >= 3) {
            await run(
              "UPDATE users SET account_status='suspended_attendance',is_active=0 WHERE id=?",
              [studentId],
            );
            io?.to(String(studentId)).emit('account_suspended', {
              reason: 'suspended_attendance', lectureId, strikeLevel,
            });
          }
          resultRecords.push({ studentId, status, strikeLevel, whatsappStatus });
        } else {
          resultRecords.push({ studentId, status });
        }
      }
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      return res.status(error.status || 500).json({ error: error.message });
    }
    res.json({ ok: true, records: resultRecords });
  });

  router.post('/api/attendance/:studentId/excuse', authMiddleware, async (req, res) => {
    const studentId = Number(req.params.studentId);
    const lectureId = Number(req.body.lectureId);
    const reason = String(req.body.reason || '').trim().slice(0, 500);
    const lecture = await get('SELECT * FROM lectures WHERE id=?', [lectureId]);
    if (!lecture || !Number.isSafeInteger(studentId) || !reason) {
      return res.status(400).json({ error: 'بيانات الاعتراض أو المحاضرة غير صالحة' });
    }
    const access = await getCommunityAccess(req, lecture.community_id);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'اعتماد العذر متاح لمعلم المجتمع والإدارة فقط' });
    }
    const record = await get(
      'SELECT * FROM attendance_records WHERE lecture_id=? AND student_id=?',
      [lectureId, studentId],
    );
    if (!record) return res.status(404).json({ error: 'سجل الغياب غير موجود' });
    await run('BEGIN IMMEDIATE');
    try {
      await run(
        "UPDATE attendance_records SET status='excused',marked_by=?,marked_at=? WHERE id=?",
        [req.userId, now(), record.id],
      );
      await run(
        `UPDATE absence_escalations SET excused_by=?,excused_at=?
         WHERE lecture_id=? AND student_id=?`,
        [req.userId, now(), lectureId, studentId],
      );
      const remaining = await get(
        `SELECT COUNT(*) AS count FROM attendance_records a
         JOIN lectures l ON l.id=a.lecture_id
         WHERE a.student_id=? AND a.status='absent' AND l.community_id=?`,
        [studentId, lecture.community_id],
      );
      if (Number(remaining.count || 0) < 3) {
        const student = await get('SELECT account_status FROM users WHERE id=?', [studentId]);
        if (student?.account_status === 'suspended_attendance') {
          await run(
            "UPDATE users SET account_status='active',is_active=1 WHERE id=?",
            [studentId],
          );
          await run(
            `UPDATE absence_escalations SET reinstated_by=?,reinstated_at=?
             WHERE student_id=? AND reinstated_at IS NULL`,
            [req.userId, now(), studentId],
          );
        }
      }
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
    await writeAdminLog(req.currentUser, 'attendance_absence_excused', { id: studentId }, reason);
    io?.to(String(studentId)).emit('attendance_reinstated', { lectureId });
    res.json({ ok: true, status: 'excused' });
  });

  router.get('/api/communities/:communityId/attendance', authMiddleware, async (req, res) => {
    const communityId = Number(req.params.communityId);
    const access = await getCommunityAccess(req, communityId);
    if (access.error) return res.status(access.status).json({ error: access.error });
    if (!canManageCommunity(req, access)) {
      return res.status(403).json({ error: 'كشف الحضور متاح لمعلم المجتمع فقط' });
    }
    const rows = await all(
      `SELECT l.id AS lecture_id,l.title,l.starts_at,a.student_id,u.name,u.parent_phone_e164,
        a.status,a.marked_at,e.strike_level,e.whatsapp_status,e.notified_parent_at
       FROM lectures l LEFT JOIN attendance_records a ON a.lecture_id=l.id
       LEFT JOIN users u ON u.id=a.student_id
       LEFT JOIN absence_escalations e ON e.lecture_id=l.id AND e.student_id=a.student_id
       WHERE l.community_id=? ORDER BY l.starts_at DESC,u.name`,
      [communityId],
    );
    res.json({ attendance: rows });
  });

  return router;
}

module.exports = createTeachingRouter;
