const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { PDFParse } = require('pdf-parse');
const { rateLimit } = require('express-rate-limit');
const {
  aiTutorFallbackModels, aiTutorMaxAttempts, aiTutorPrimaryModel, aiTutorTimeoutMs,
  geminiApiKey, uploadsDir,
} = require('../config');
const { all, get, run } = require('../db');
const { authMiddleware, requireRank, writeAdminLog } = require('../middleware');
const { EDUCATION_STAGES, canViewAllStages, isApprovedTeacher } = require('../education');
const { roleLevel } = require('../roles');
const { now, signUploadUrl } = require('../utils');
const { resourceUpload } = require('../upload');

const tutorLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'طلبات كثيرة للمعلم الذكي. حاول مرة أخرى لاحقًا.' },
});
const recentModelWarnings = new Map();

function createLearningRouter({ io } = {}) {
  const router = express.Router();

  function modelRetryDelay(response, attempt) {
    const retryAfter = response?.headers?.get('retry-after');
    let delay = 250 * (2 ** attempt);
    if (retryAfter) {
      const seconds = Number(retryAfter);
      const parsedDate = Date.parse(retryAfter);
      if (Number.isFinite(seconds)) delay = seconds * 1000;
      else if (Number.isFinite(parsedDate)) delay = Math.max(0, parsedDate - Date.now());
    }
    return Math.min(Math.max(0, delay), 3000) * (0.8 + (Math.random() * 0.4));
  }

  function warnModelUnavailable(model, status) {
    const lastWarning = recentModelWarnings.get(model) || 0;
    if (Date.now() - lastWarning < 60000) return;
    recentModelWarnings.set(model, Date.now());
    console.warn('Gemini tutor model unavailable; trying next configured model', { model, status });
  }

  function delayWithSignal(delay, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new Error('انتهت مهلة معالجة الملف'));
        return;
      }
      const onAbort = () => {
        clearTimeout(timer);
        reject(new Error('انتهت مهلة معالجة الملف'));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, delay);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  async function uploadTutorFile(attachment, signal, onFileReady) {
    const filename = path.basename(attachment.storage_path || '');
    const filePath = path.resolve(uploadsDir, filename);
    const relativePath = path.relative(uploadsDir, filePath);
    if (!filename || !relativePath || relativePath.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relativePath) || !fs.existsSync(filePath)) {
      throw new Error('ملف المرفق غير موجود أو مساره غير صالح');
    }
    const uploadStart = await fetch(
      `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(geminiApiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Upload-Protocol': 'resumable',
          'X-Goog-Upload-Command': 'start',
          'X-Goog-Upload-Header-Content-Length': String(attachment.file_size),
          'X-Goog-Upload-Header-Content-Type': attachment.mime_type,
        },
        body: JSON.stringify({ file: { display_name: attachment.file_name } }),
        signal,
      },
    );
    if (!uploadStart.ok) throw new Error('تعذر تجهيز الملف لدى خدمة Gemini');
    const uploadUrl = uploadStart.headers.get('x-goog-upload-url');
    if (!uploadUrl) throw new Error('لم تُرجع خدمة Gemini عنوان رفع الملف');

    const uploaded = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Command': 'upload, finalize',
        'X-Goog-Upload-Offset': '0',
        'Content-Type': attachment.mime_type,
        'Content-Length': String(attachment.file_size),
      },
      body: fs.createReadStream(filePath),
      duplex: 'half',
      signal,
    });
    if (!uploaded.ok) throw new Error('تعذر رفع الملف إلى خدمة Gemini');
    let file = (await uploaded.json()).file;
    if (!file?.name || !file.uri) throw new Error('استجابة ملف Gemini غير مكتملة');
    onFileReady(file);
    while (file.state === 'PROCESSING') {
      await delayWithSignal(750, signal);
      const status = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${file.name}?key=${encodeURIComponent(geminiApiKey)}`,
        { signal },
      );
      if (!status.ok) throw new Error('تعذر التحقق من جاهزية ملف Gemini');
      file = await status.json();
      onFileReady(file);
      if (file.state === 'FAILED') throw new Error('لم تتمكن خدمة Gemini من معالجة الملف');
    }
    if (file.state && file.state !== 'ACTIVE') {
      throw new Error('ملف Gemini غير جاهز للتحليل');
    }
    return file;
  }

  async function deleteTutorFile(file) {
    if (!file?.name) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${file.name}?key=${encodeURIComponent(geminiApiKey)}`,
        { method: 'DELETE', signal: controller.signal },
      );
    } catch (error) {
      console.warn('Gemini temporary file cleanup failed', { name: file.name, error: error.message });
    } finally {
      clearTimeout(timeout);
    }
  }

  async function extractResourceText(resource) {
    if (!resource.url || !resource.url.startsWith('/uploads/')) return '';
    const filename = path.basename(resource.url.split('?')[0]);
    const filePath = path.join(__dirname, '..', 'uploads', filename);
    if (!fs.existsSync(filePath)) return '';
    const stat = fs.statSync(filePath);
    if (stat.size > 50 * 1024 * 1024) return '';
    if (filename.toLowerCase().endsWith('.pdf')) {
      const parser = new PDFParse({ data: fs.readFileSync(filePath) });
      try {
        const result = await parser.getText();
        return String(result.text || '').replace(/\s+/g, ' ').trim().slice(0, 50000);
      } finally {
        await parser.destroy();
      }
    }
    if (filename.toLowerCase().endsWith('.txt')) {
      return fs.readFileSync(filePath, 'utf8').slice(0, 50000);
    }
    return '';
  }

  router.get('/api/resources', authMiddleware, async (req, res) => {
    const search = String(req.query.search || '').trim().slice(0, 100).toLowerCase();
    const canViewEveryStage = canViewAllStages(req.currentUser);
    const stage = canViewEveryStage
      ? String(req.query.stage || '')
      : req.currentUser.account_type === 'student'
        ? req.currentUser.education_stage
        : String(req.query.stage || '');
    if (req.currentUser.account_type === 'student' && !canViewEveryStage && !stage) {
      return res.status(403).json({ error: 'اختر مرحلتك التعليمية أولًا' });
    }
    if (stage && !EDUCATION_STAGES.includes(stage)) {
      return res.status(400).json({ error: 'المرحلة التعليمية غير صالحة' });
    }
    const includeAllStages = canViewEveryStage && !stage;
    const canReviewResources = roleLevel(req.currentUser.role) >= 3;
    const canViewOwnUnapprovedResources = canReviewResources || isApprovedTeacher(req.currentUser);
    const rows = await all(
      `SELECT r.*,u.name AS creator_name
       FROM resources r JOIN users u ON u.id=r.created_by
       WHERE (r.status='approved' AND (?=1 OR r.education_stage=?))
          OR (r.created_by=? AND ?=1)
          OR (?=1 AND (?=1 OR r.education_stage=?))
       ORDER BY r.created_at DESC LIMIT 200`,
      [
        includeAllStages ? 1 : 0,
        stage,
        req.userId,
        canViewOwnUnapprovedResources ? 1 : 0,
        canReviewResources ? 1 : 0,
        canReviewResources && !stage ? 1 : 0,
        stage,
      ],
    );
    const filtered = rows.filter((resource) =>
      `${resource.title} ${resource.description} ${resource.subject}`.toLowerCase().includes(search));
    res.json({
      resources: filtered.map((resource) => ({
        id: resource.id,
        title: resource.title,
        description: resource.description,
        subject: resource.subject,
        type: resource.resource_type,
        stage: resource.education_stage,
        content: resource.content,
        url: signUploadUrl(resource.url),
        status: resource.status,
        createdBy: resource.created_by,
        creatorName: resource.creator_name,
        createdAt: resource.created_at,
      })),
    });
  });

  router.post('/api/resources', authMiddleware, resourceUpload.single('file'), async (req, res) => {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const subject = String(req.body.subject || '').trim();
    const type = String(req.body.type || '');
    const stage = String(req.body.stage || '');
    const content = String(req.body.content || '').trim();
    const externalUrl = String(req.body.url || '').trim();
    const canPublish = isApprovedTeacher(req.currentUser) || roleLevel(req.currentUser.role) >= 3;
    const cleanFile = () => {
      if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    };
    if (!canPublish) {
      cleanFile();
      return res.status(403).json({ error: 'إضافة المصادر متاحة للمعلمين المعتمدين والإدارة' });
    }
    if (title.length < 2 || title.length > 140 || description.length > 1000 ||
        subject.length < 2 || subject.length > 60 || content.length > 12000 ||
        !['link', 'document', 'summary', 'lecture'].includes(type) ||
        !EDUCATION_STAGES.includes(stage)) {
      cleanFile();
      return res.status(400).json({ error: 'بيانات المصدر غير صالحة' });
    }
    if (externalUrl) {
      try {
        if (new URL(externalUrl).protocol !== 'https:') throw new Error('invalid protocol');
      } catch {
        cleanFile();
        return res.status(400).json({ error: 'يجب أن يبدأ رابط المصدر بـ HTTPS' });
      }
    }
    const url = req.file ? `/uploads/${req.file.filename}` : externalUrl || null;
    if ((type === 'link' && !url) ||
        (['document', 'lecture'].includes(type) && !url && !content)) {
      cleanFile();
      return res.status(400).json({ error: 'أضف رابطًا أو ملفًا أو محتوى للمصدر' });
    }
    let extractedContent = content;
    if (req.file && !extractedContent) {
      try {
        extractedContent = await extractResourceText({ url });
      } catch (error) {
        console.error('Failed to extract resource text', error.message);
      }
    }
    const status = roleLevel(req.currentUser.role) >= 3 ? 'approved' : 'pending';
    const createdAt = now();
    const result = await run(
      `INSERT INTO resources(
        title,description,subject,resource_type,education_stage,content,url,status,created_by,created_at
       ) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      [title, description, subject, type, stage, extractedContent, url, status, req.userId, createdAt],
    );
    io?.emit('learning_resource_changed', {
      resourceId: result.id,
      status,
      stage,
    });
    res.status(201).json({ id: result.id, status });
  });

  router.get('/api/teacher-space/posts', authMiddleware, async (req, res) => {
    const rows = await all(
      `SELECT p.*,u.name AS teacher_name FROM teacher_posts p
       JOIN users u ON u.id=p.teacher_id
       WHERE p.status='approved' OR p.teacher_id=? OR ?=1
       ORDER BY p.created_at DESC LIMIT 100`,
      [req.userId, roleLevel(req.currentUser.role) >= 3 ? 1 : 0],
    );
    res.json({
      posts: rows.map((post) => ({
        id: post.id,
        title: post.title,
        body: post.body,
        resourceUrl: signUploadUrl(post.resource_url),
        status: post.status,
        teacherId: post.teacher_id,
        teacherName: post.teacher_name,
        createdAt: post.created_at,
      })),
    });
  });

  router.get('/api/admin/resources/pending', authMiddleware, requireRank(3), async (_req, res) => {
    const rows = await all(
      `SELECT r.*, u.name AS creator_name, u.email AS creator_email
       FROM resources r JOIN users u ON u.id=r.created_by
       ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                r.created_at DESC`,
    );
    res.json({
      resources: rows.map((resource) => ({
        id: resource.id,
        title: resource.title,
        description: resource.description,
        subject: resource.subject,
        type: resource.resource_type,
        stage: resource.education_stage,
        content: resource.content,
        url: signUploadUrl(resource.url),
        status: resource.status,
        creatorName: resource.creator_name,
        creatorEmail: resource.creator_email,
        createdAt: resource.created_at,
      })),
    });
  });

  router.post('/api/teacher-space/posts', authMiddleware, async (req, res) => {
    if (!isApprovedTeacher(req.currentUser)) {
      return res.status(403).json({ error: 'مساحة الأستاذ متاحة للمعلمين المعتمدين فقط' });
    }
    const title = String(req.body.title || '').trim();
    const body = String(req.body.body || '').trim();
    const attachmentId = String(req.body.attachmentId || '').trim();
    if (title.length < 2 || title.length > 140 || body.length > 8000 ||
        (body.length < 2 && !attachmentId)) {
      return res.status(400).json({ error: 'العنوان أو محتوى المنشور غير صالح' });
    }
    let attachment = null;
    if (attachmentId) {
      attachment = await get(
        `SELECT id,storage_path FROM attachments
         WHERE id=? AND user_id=? AND purpose='teacher_post' AND status='ready'`,
        [attachmentId, req.userId],
      );
      if (!attachment || !attachment.storage_path) {
        return res.status(400).json({ error: 'الملف المرفق غير جاهز أو غير متاح' });
      }
    }
    const createdAt = now();
    await run('BEGIN IMMEDIATE');
    let result;
    try {
      result = await run(
        `INSERT INTO teacher_posts(teacher_id,title,body,resource_url,status,created_at)
         VALUES(?,?,?,?,'pending',?)`,
        [req.userId, title, body, attachment?.storage_path || null, createdAt],
      );
      if (attachment) {
        const linked = await run(
          `UPDATE attachments SET message_id=?,updated_at=?
           WHERE id=? AND user_id=? AND purpose='teacher_post' AND status='ready'`,
          [String(result.id), createdAt, attachment.id, req.userId],
        );
        if (!linked.changes) throw new Error('تعذر ربط ملف المحاضرة بالمنشور');
      }
      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
    res.status(201).json({ id: result.id, status: 'pending' });
  });

  router.patch('/api/admin/resources/:resourceId/review', authMiddleware, requireRank(3), async (req, res) => {
    const resourceId = Number(req.params.resourceId);
    const status = String(req.body.status || '');
    if (!Number.isSafeInteger(resourceId) || resourceId <= 0 ||
        !['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'بيانات مراجعة المصدر غير صالحة' });
    }
    const resource = await get('SELECT * FROM resources WHERE id=?', [resourceId]);
    if (!resource) return res.status(404).json({ error: 'المصدر غير موجود' });
    if (resource.status !== 'pending') return res.status(409).json({ error: 'تمت مراجعة المصدر بالفعل' });
    await run(
      'UPDATE resources SET status=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status=?',
      [status, req.userId, now(), resourceId, 'pending'],
    );
    await writeAdminLog(req.currentUser, `resource_${status}`, {
      id: resource.created_by,
      email: (await get('SELECT email FROM users WHERE id=?', [resource.created_by]))?.email,
    }, resource.title);
    io?.emit('learning_resource_changed', {
      resourceId: resource.id,
      status,
      stage: resource.education_stage,
    });
    res.json({ ok: true, status });
  });

  router.delete('/api/admin/resources/:resourceId', authMiddleware, requireRank(3), async (req, res) => {
    const resourceId = Number(req.params.resourceId);
    if (!Number.isSafeInteger(resourceId) || resourceId <= 0) {
      return res.status(400).json({ error: 'معرّف المصدر غير صالح' });
    }
    const resource = await get('SELECT * FROM resources WHERE id=?', [resourceId]);
    if (!resource) return res.status(404).json({ error: 'المصدر غير موجود' });
    await run('DELETE FROM resources WHERE id=?', [resourceId]);
    if (resource.url) {
      const filename = path.basename(resource.url.split('?')[0]);
      const filePath = path.join(__dirname, '..', 'uploads', filename);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    await writeAdminLog(req.currentUser, 'resource_deleted', {
      id: resource.created_by,
      email: (await get('SELECT email FROM users WHERE id=?', [resource.created_by]))?.email,
    }, resource.title);
    io?.emit('learning_resource_changed', {
      resourceId: resource.id,
      status: 'deleted',
      stage: resource.education_stage,
    });
    res.json({ ok: true });
  });

  router.get('/api/admin/teacher-space/posts', authMiddleware, requireRank(3), async (_req, res) => {
    const rows = await all(
      `SELECT p.*, u.name AS teacher_name
       FROM teacher_posts p JOIN users u ON u.id=p.teacher_id
       ORDER BY CASE p.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                p.created_at DESC`,
    );
    res.json({
      posts: rows.map((post) => ({
        id: post.id,
        title: post.title,
        body: post.body,
        resourceUrl: signUploadUrl(post.resource_url),
        status: post.status,
        teacherId: post.teacher_id,
        teacherName: post.teacher_name,
        createdAt: post.created_at,
        reviewedAt: post.reviewed_at,
      })),
    });
  });

  router.delete('/api/admin/teacher-space/posts/:postId', authMiddleware, requireRank(3), async (req, res) => {
    const postId = Number(req.params.postId);
    if (!Number.isSafeInteger(postId) || postId <= 0) {
      return res.status(400).json({ error: 'معرّف المنشور غير صالح' });
    }
    const post = await get('SELECT * FROM teacher_posts WHERE id=?', [postId]);
    if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
    await run('DELETE FROM teacher_posts WHERE id=?', [postId]);
    res.json({ ok: true });
  });

  router.patch('/api/admin/teacher-space/posts/:postId/review', authMiddleware, requireRank(3), async (req, res) => {
    const postId = Number(req.params.postId);
    const status = String(req.body.status || '');
    if (!Number.isSafeInteger(postId) || postId <= 0 ||
        !['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'بيانات مراجعة المنشور غير صالحة' });
    }
    const post = await get('SELECT * FROM teacher_posts WHERE id=?', [postId]);
    if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
    if (post.status !== 'pending') return res.status(409).json({ error: 'تمت مراجعة المنشور بالفعل' });
    await run(
      'UPDATE teacher_posts SET status=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status=?',
      [status, req.userId, now(), postId, 'pending'],
    );
    res.json({ ok: true, status });
  });

  async function handleTutorRequest(req, res, streaming = false) {
    const sendError = (status, payload) => {
      if (!streaming) return res.status(status).json(payload);
      if (!res.headersSent) {
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();
      }
      res.write(`event: error\ndata: ${JSON.stringify(payload)}\n\n`);
      return res.end();
    };
    const sendEvent = (event, payload) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };
    const question = String(req.body.question || '').trim();
    const mode = String(req.body.mode || 'explain');
    const attachmentId = String(req.body.attachmentId || '').trim();
    const requestId = /^[a-zA-Z0-9_-]{1,100}$/.test(String(req.body.requestId || ''))
      ? String(req.body.requestId)
      : crypto.randomUUID();
    if ((!attachmentId && question.length < 2) || question.length > 3000 ||
        !['explain', 'simplify', 'summarize', 'quiz'].includes(mode)) {
      return res.status(400).json({ error: 'السؤال أو نوع المساعدة غير صالح' });
    }
    let attachment = null;
    if (attachmentId) {
      attachment = await get(
        `SELECT * FROM attachments
         WHERE id=? AND user_id=? AND purpose='tutor' AND status IN ('ready','processed')`,
        [attachmentId, req.userId],
      );
      if (!attachment || !attachment.storage_path ||
          (req.currentUser.account_type === 'student' &&
            attachment.education_stage !== req.currentUser.education_stage)) {
        return res.status(404).json({ error: 'المرفق غير موجود أو غير متاح لمرحلتك' });
      }
    }
    const sources = canViewAllStages(req.currentUser)
      ? await all(
        `SELECT id,title,subject,description,content,url FROM resources
         WHERE status='approved'
         ORDER BY created_at DESC LIMIT 12`,
      )
      : req.currentUser.education_stage
        ? await all(
          `SELECT id,title,subject,description,content,url FROM resources
           WHERE status='approved' AND education_stage=?
           ORDER BY created_at DESC LIMIT 12`,
          [req.currentUser.education_stage],
        )
        : [];
    for (const source of sources) {
      if (String(source.content || '').trim() || String(source.description || '').trim()) continue;
      try {
        const extracted = await extractResourceText(source);
        if (extracted) {
          source.content = extracted;
          await run('UPDATE resources SET content=? WHERE id=?', [extracted, source.id]);
        }
      } catch (error) {
        console.error('Failed to extract existing resource text', error.message);
      }
    }
    if (!geminiApiKey) {
      return sendError(503, {
        error: 'MODEL_UNAVAILABLE',
        message: 'المعلم الذكي غير مفعّل؛ راجع إعدادات GEMINI_API_KEY.',
        triedModels: [],
        retryAfterSeconds: 30,
      });
    }
    if (streaming) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();
    }
    const task = {
      explain: 'أجب بشكل طبيعي ومباشر على رسالة المستخدم، وإن كانت سؤالًا فاشرحه بدقة وبأسلوب مناسب.',
      simplify: 'بسّط الشرح إلى خطوات قصيرة وواضحة.',
      summarize: 'لخّص المعلومات ذات الصلة في نقاط موجزة.',
      quiz: 'أنشئ اختبارًا قصيرًا من ثلاثة أسئلة مع الإجابات في نهاية الرد.',
    }[mode];
    const sourceText = sources.map((source, index) =>
      `[${index + 1}] ${source.title} - ${source.subject}\n${source.description.slice(0, 500)}\n${source.content.slice(0, 1500)}\nملف المصدر المتاح: ${source.url || 'لا يوجد'}`,
    ).join('\n\n') || 'لا توجد مصادر معتمدة ذات صلة متاحة حاليًا.';
    const attemptedModels = new Set();
    const candidates = [...new Set([aiTutorPrimaryModel, ...aiTutorFallbackModels].filter(Boolean))]
      .slice(0, aiTutorMaxAttempts);
    const triedModels = [];
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), aiTutorTimeoutMs);
    let geminiFile = null;
    const onAborted = () => controller.abort();
    const onClosed = () => {
      if (!res.writableEnded) controller.abort();
    };
    req.once('aborted', onAborted);
    res.once('close', onClosed);
    try {
      if (attachment) {
        await run(
          'UPDATE attachments SET message_id=?,updated_at=? WHERE id=? AND user_id=?',
          [requestId, now(), attachmentId, req.userId],
        );
        geminiFile = await uploadTutorFile(attachment, controller.signal, (file) => {
          geminiFile = file;
        });
      }
      const requestGemini = (model) => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: 'أنت مساعد ذكي وودود. أجب عن الرسائل والأسئلة العامة بصورة طبيعية، حتى إن لم تكن بصيغة سؤال أو لم تتعلق بالدراسة. استخدم المصادر المعتمدة المقدمة عندما تكون ذات صلة، واذكر مراجعها [رقم المصدر] للمعلومات المأخوذة منها. إذا لم توجد مصادر مفيدة، أجب من معرفتك العامة ولا تدّع أن الإجابة من المكتبة. وضّح عدم اليقين عند الحاجة، ولا تختلق مراجع أو حقائق.',
              }],
            },
            contents: [{
              role: 'user',
              parts: [
                {
                  text: `${task}\n\nمصادر مرحلة الطالب:\n${sourceText}\n\nالمرفق: ${attachment
                    ? `${attachment.file_name} (${attachment.mime_type}, ${attachment.file_size} bytes)`
                    : 'لا يوجد'}\n\nسؤال الطالب:\n${question || 'حلل المرفق واشرح أهم ما يحتويه.'}`,
                },
                ...(geminiFile ? [{
                  fileData: { mimeType: attachment.mime_type, fileUri: geminiFile.uri },
                }] : []),
              ],
            }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
          }),
        },
      );
      let response = null;
      let retryAfterSeconds = 1;
      let lastStatus = null;
      for (let index = 0; index < candidates.length; index += 1) {
        const model = candidates[index];
        if (attemptedModels.has(model) || controller.signal.aborted) continue;
        attemptedModels.add(model);
        triedModels.push(model);
        try {
          response = await requestGemini(model);
        } catch (error) {
          if (controller.signal.aborted || error.name === 'AbortError') break;
          lastStatus = 503;
          warnModelUnavailable(model, 'network');
        }
        if (response?.ok) {
          lastStatus = null;
          break;
        }
        if (response) {
          lastStatus = response.status;
          const retryAfter = response.headers.get('retry-after');
          const parsed = Number(retryAfter);
          const parsedDate = Date.parse(retryAfter || '');
          const retrySeconds = Number.isFinite(parsed)
            ? Math.ceil(parsed)
            : Number.isFinite(parsedDate)
              ? Math.ceil(Math.max(0, parsedDate - Date.now()) / 1000)
              : 1;
          retryAfterSeconds = Math.max(1, Math.min(60, retrySeconds));
          warnModelUnavailable(model, response.status);
          if (response.status === 401 || response.status === 403) break;
          if (![404, 429, 500, 502, 503, 504].includes(response.status)) {
            return sendError(502, { error: 'رفضت خدمة Gemini الطلب؛ تحقق من إعدادات النموذج.' });
          }
        }
        if (index + 1 < candidates.length && !controller.signal.aborted) {
          await delayWithSignal(modelRetryDelay(response, index), controller.signal).catch(() => {});
        }
        response = null;
      }
      if (!response?.ok) {
        return sendError(503, {
          error: 'MODEL_UNAVAILABLE',
          message: controller.signal.aborted
            ? 'انتهت مهلة طلب المساعد أو تم إيقافه.'
            : 'نماذج المساعد غير متاحة مؤقتًا. حاول مرة أخرى لاحقًا.',
          triedModels,
          retryAfterSeconds,
          status: lastStatus,
        });
      }
      const responseModel = triedModels[triedModels.length - 1];
      const payload = await response.json();
      const answer = payload.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || '').join('').trim();
      if (!answer) return sendError(502, { error: 'لم تُرجع خدمة Gemini إجابة صالحة.' });
      if (attachment) {
        await run(
          "UPDATE attachments SET status='processed',updated_at=? WHERE id=? AND user_id=?",
          [now(), attachmentId, req.userId],
        );
      }
      const result = {
        requestId,
        answer,
        provider: 'google-gemini',
        modelUsed: responseModel,
        isFallback: responseModel !== aiTutorPrimaryModel,
        sources: sources.map((source, index) => ({
          id: source.id,
          reference: index + 1,
          title: source.title,
          subject: source.subject,
          url: signUploadUrl(source.url),
        })),
      };
      if (streaming) {
        const characters = Array.from(answer);
        for (let index = 0; index < characters.length; index += 48) {
          if (controller.signal.aborted || res.writableEnded) break;
          sendEvent('chunk', {
            requestId,
            chunk: characters.slice(index, index + 48).join(''),
          });
          await new Promise((resolve) => setTimeout(resolve, 12));
        }
        if (!controller.signal.aborted && !res.writableEnded) {
          const { answer: _answer, ...metadata } = result;
          sendEvent('done', metadata);
          res.end();
        }
      } else {
        res.json(result);
      }
    } catch (error) {
      if (attachment && geminiFile) {
        await run(
          "UPDATE attachments SET status='ready',updated_at=? WHERE id=? AND user_id=? AND status='processed'",
          [now(), attachmentId, req.userId],
        ).catch(() => {});
      }
      if (!res.writableEnded) {
        if (controller.signal.aborted) {
          return sendError(503, {
            error: 'MODEL_UNAVAILABLE',
            message: 'انتهت مهلة طلب المساعد أو تم إيقافه.',
            triedModels,
            retryAfterSeconds: 1,
          });
        }
        if (streaming) {
          return sendError(502, { error: 'تعذر إكمال إجابة المساعد. حاول مرة أخرى.' });
        }
        console.error('AI tutor request failed', { error: error.message, requestId });
        return res.status(502).json({ error: 'تعذر تحليل المرفق أو إكمال الإجابة. حاول مرة أخرى.' });
      }
    } finally {
      clearTimeout(deadline);
      req.removeListener('aborted', onAborted);
      res.removeListener('close', onClosed);
      await deleteTutorFile(geminiFile);
    }
  }

  router.post('/api/tutor', authMiddleware, tutorLimiter, (req, res) =>
    handleTutorRequest(req, res, false));
  router.post('/api/tutor/stream', authMiddleware, tutorLimiter, (req, res) =>
    handleTutorRequest(req, res, true));

  return router;
}

module.exports = createLearningRouter;
