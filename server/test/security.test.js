const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');

const tempDir = fs.mkdtempSync(path.join(__dirname, '..', '.test-tmp-'));
process.env.SQLITE_DB_PATH = path.join(tempDir, 'test.sqlite');
process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
process.env.JWT_SECRET = 'test-secret-that-is-definitely-over-32-chars-long';
process.env.FOUNDER_EMAIL = 'founder@test.local';
process.env.GOOGLE_CLIENT_ID = '';
process.env.GEMINI_API_KEY = 'test-gemini-key';
process.env.GEMINI_MODEL = 'gemini-3.8-flash';
process.env.AI_TUTOR_PRIMARY_MODEL = 'gemini-3.8-flash';
process.env.AI_TUTOR_FALLBACK_MODELS = 'gemini-3.6-flash,gemini-4-hydrogen,gemini-3.1-flash-lite,gemini-3.6-flash';
process.env.AI_TUTOR_MAX_ATTEMPTS = '4';
process.env.WHATSAPP_ACCESS_TOKEN = '';
process.env.WHATSAPP_PHONE_NUMBER_ID = '';

const { db, get, migrate, run } = require('../src/db');
const { server } = require('../src/index');
const { extensionForMime, MAX_RESOURCE_FILE_SIZE } = require('../src/upload');
const { safeStoredPath } = require('../src/routes/uploads');
const { normalizePhone } = require('../src/whatsapp');
const {
  provisionApprovedTeacherCommunities,
} = require('../src/education');
const {
  isValidUploadFilename,
  signToken,
  signUploadUrl,
  verifyUploadSignature,
} = require('../src/utils');

let baseUrl = '';
let userAToken = '';
let userBToken = '';
let supervisorToken = '';
let userAId = 0;
let userBId = 0;
let chatId = 0;
let otherChatId = 0;
let otherMessageId = 0;
let founderToken = '';
let founderId = 0;

test.before(async () => {
  await migrate();
  const hash = await bcrypt.hash('TestPassword123!', 4);
  const now = new Date().toISOString();
  const a = await run(
    "INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at) VALUES(?,?,?,1,1,'user',?)",
    ['Alice', 'alice@test.local', hash, now],
  );
  const b = await run(
    "INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at) VALUES(?,?,?,1,1,'user',?)",
    ['Bob', 'bob@test.local', hash, now],
  );
  const c = await run(
    "INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at) VALUES(?,?,?,1,1,'user',?)",
    ['Charlie', 'charlie@test.local', hash, now],
  );
  await run(
    "UPDATE users SET education_stage='secondary_1' WHERE id IN (?,?,?)",
    [a.id, b.id, c.id],
  );
  const supervisor = await run(
    "INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at) VALUES(?,?,?,1,1,'supervisor',?)",
    ['Supervisor', 'supervisor@test.local', hash, now],
  );
  const founder = await run(
    "INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at) VALUES(?,?,?,1,1,'founder',?)",
    ['Founder', 'founder@test.local', hash, now],
  );
  userAId = a.id;
  userBId = b.id;
  userAToken = signToken({ id: a.id, email: 'alice@test.local' });
  userBToken = signToken({ id: b.id, email: 'bob@test.local' });
  supervisorToken = signToken({ id: supervisor.id, email: 'supervisor@test.local' });
  founderId = founder.id;
  founderToken = signToken({ id: founder.id, email: 'founder@test.local' });

  const chat = await run(
    "INSERT INTO chats(type,created_by,created_at,direct_key) VALUES('direct',?,?,?)",
    [a.id, now, `${a.id}:${b.id}`],
  );
  chatId = chat.id;
  await run('INSERT INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?),(?,?,?,?)',
    [chatId, a.id, 'member', now, chatId, b.id, 'member', now]);

  const otherChat = await run(
    "INSERT INTO chats(type,created_by,created_at,direct_key) VALUES('direct',?,?,?)",
    [b.id, now, `${b.id}:${c.id}`],
  );
  otherChatId = otherChat.id;
  await run('INSERT INTO chat_members(chat_id,user_id,role,joined_at) VALUES(?,?,?,?),(?,?,?,?)',
    [otherChatId, b.id, 'member', now, otherChatId, c.id, 'member', now]);
  const otherMsg = await run(
    'INSERT INTO messages(chat_id,sender_id,text,status,created_at) VALUES(?,?,?,?,?)',
    [otherChatId, c.id, 'Secret message', 'sent', now],
  );
  otherMessageId = otherMsg.id;

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test('password reset endpoints validate input and prevent account enumeration', async () => {
  const invalid = await fetch(`${baseUrl}/api/auth/password-reset/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email' }),
  });
  assert.equal(invalid.status, 400);

  const unknown = await fetch(`${baseUrl}/api/auth/password-reset/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'unknown-reset@test.local' }),
  });
  assert.equal(unknown.status, 200);

  const invalidConfirm = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alice@test.local', code: '000000', newPassword: 'short' }),
  });
  assert.equal(invalidConfirm.status, 400);
});

test('Google sign-in reports missing server configuration instead of issuing a session', async () => {
  const response = await fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: 'not-a-real-google-token' }),
  });
  assert.equal(response.status, 503, await response.clone().text());
  assert.match((await response.json()).error, /GOOGLE_CLIENT_ID/);
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => db.close(resolve));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('upload filenames and signed URLs validate properly', () => {
  assert.equal(MAX_RESOURCE_FILE_SIZE, 1024 * 1024 * 1024);
  assert.equal(isValidUploadFilename('safe-file_123.jpg'), true);
  assert.equal(isValidUploadFilename('../secret.env'), false);
  assert.equal(isValidUploadFilename('a/b.png'), false);
  assert.equal(extensionForMime('image/png'), '.png');
  assert.equal(extensionForMime('text/html'), null);
  assert.equal(extensionForMime('application/javascript'), null);

  const signed = signUploadUrl('/uploads/sample.jpg');
  const parsed = new URL(`http://localhost${signed}`);
  assert.equal(
    verifyUploadSignature('sample.jpg', parsed.searchParams.get('exp'), parsed.searchParams.get('sig')),
    true,
  );
  assert.equal(
    verifyUploadSignature('other.jpg', parsed.searchParams.get('exp'), parsed.searchParams.get('sig')),
    false,
  );
  assert.equal(
    verifyUploadSignature('sample.jpg', '1', parsed.searchParams.get('sig')),
    false,
  );
});

test('unauthenticated upload access is blocked', async () => {
  const res = await fetch(`${baseUrl}/uploads/nonexistent.jpg`);
  assert.equal(res.status, 401);
  assert.throws(() => safeStoredPath('../secret.env'));
  assert.throws(() => safeStoredPath('..\\secret.env'));
});

test('permanent account removal preserves attendance and removes user foreign-key references', async () => {
  const now = new Date().toISOString();
  const target = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at)
     VALUES(?,?,?,1,1,'user',?)`,
    ['Attendance recorder', 'attendance-recorder@test.local', 'not-used', now],
  );
  const community = await run(
    'INSERT INTO communities(name,created_by,created_at) VALUES(?,?,?)',
    ['Retained community', userBId, now],
  );
  const lecture = await run(
    `INSERT INTO lectures(community_id,teacher_id,title,starts_at,created_at)
     VALUES(?,?,?,?,?)`,
    [community.id, userBId, 'Retained lesson', now, now],
  );
  await run(
    `INSERT INTO attendance_records(lecture_id,student_id,status,marked_by,marked_at)
     VALUES(?,?,'present',?,?)`,
    [lecture.id, userAId, target.id, now],
  );
  const authoredResource = await run(
    `INSERT INTO resources(
      title,description,subject,resource_type,education_stage,content,status,created_by,created_at
    ) VALUES('Target resource','','Physics','summary','secondary_1','content','approved',?,?)`,
    [target.id, now],
  );
  const retainedResource = await run(
    `INSERT INTO resources(
      title,description,subject,resource_type,education_stage,content,status,created_by,reviewed_by,
      reviewed_at,created_at
    ) VALUES('Reviewed resource','','Physics','summary','secondary_2','content','pending',?,?,?,?)`,
    [userBId, target.id, now, now],
  );
  const authoredPost = await run(
    `INSERT INTO teacher_posts(teacher_id,title,body,status,created_at)
     VALUES(?,'Target post','post body','approved',?)`,
    [target.id, now],
  );
  const retainedPost = await run(
    `INSERT INTO teacher_posts(teacher_id,title,body,status,reviewed_by,reviewed_at,created_at)
     VALUES(?,'Reviewed post','post body','approved',?,?,?)`,
    [userBId, target.id, now, now],
  );
  const reviewedApplicationUser = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at)
     VALUES(?,?,?,1,1,'user',?)`,
    ['Application owner', 'application-owner@test.local', 'not-used', now],
  );
  await run(
    `INSERT INTO teacher_applications(user_id,status,reviewed_by,reviewed_at,created_at)
     VALUES(?,'approved',?,?,?)`,
    [reviewedApplicationUser.id, target.id, now, now],
  );
  const response = await fetch(`${baseUrl}/api/admin/users/${target.id}/permanent`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${founderToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirmEmail: 'attendance-recorder@test.local' }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(await get('SELECT id FROM users WHERE id=?', [target.id]), undefined);
  const record = await get(
    'SELECT marked_by FROM attendance_records WHERE lecture_id=? AND student_id=?',
    [lecture.id, userAId],
  );
  assert.equal(record.marked_by, founderId);
  assert.equal(await get('SELECT id FROM resources WHERE id=?', [authoredResource.id]), undefined);
  assert.equal(await get('SELECT id FROM teacher_posts WHERE id=?', [authoredPost.id]), undefined);
  assert.equal((await get('SELECT reviewed_by FROM resources WHERE id=?', [retainedResource.id])).reviewed_by, null);
  assert.equal((await get('SELECT reviewed_by FROM teacher_posts WHERE id=?', [retainedPost.id])).reviewed_by, null);
  assert.equal(
    (await get('SELECT reviewed_by FROM teacher_applications WHERE user_id=?', [reviewedApplicationUser.id])).reviewed_by,
    null,
  );
  await run('DELETE FROM resources WHERE id=?', [retainedResource.id]);
});

test('permanent account removal returns a clear conflict and rolls back on a remaining constraint', async () => {
  const now = new Date().toISOString();
  const target = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at)
     VALUES(?,?,?,1,1,'user',?)`,
    ['Blocked deletion', 'blocked-deletion@test.local', 'not-used', now],
  );
  await run(
    `CREATE TRIGGER test_block_user_delete BEFORE DELETE ON users
     WHEN OLD.id=${Number(target.id)}
     BEGIN SELECT RAISE(ABORT,'FOREIGN KEY constraint failed'); END`,
  );
  const response = await fetch(`${baseUrl}/api/admin/users/${target.id}/permanent`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${founderToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirmEmail: 'blocked-deletion@test.local' }),
  });
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /تعذر حذف الحساب/);
  assert.ok(await get('SELECT id FROM users WHERE id=?', [target.id]));
  await run('DROP TRIGGER test_block_user_delete');
});

test('teacher rooms provision idempotently and scope posts, quizzes, live access and attendance', async () => {
  const now = new Date().toISOString();
  const teacher = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      education_stage,education_track,teacher_approval_status,created_at)
     VALUES(?,?,?,1,1,'user','teacher','secondary_1','azhar','approved',?)`,
    ['Community teacher', 'community-teacher@test.local', 'not-used', now],
  );
  const teacherToken = signToken({ id: teacher.id, email: 'community-teacher@test.local' });
  const memberStudent = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      education_stage,education_track,created_at)
     VALUES(?,?,?,1,1,'user','student','secondary_1','azhar',?)`,
    ['Azhar community student', 'azhar-community-student@test.local', 'not-used', now],
  );
  const otherTrackStudent = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      education_stage,education_track,created_at)
     VALUES(?,?,?,1,1,'user','student','secondary_1','general',?)`,
    ['General community student', 'general-community-student@test.local', 'not-used', now],
  );
  const memberStudentToken = signToken({
    id: memberStudent.id, email: 'azhar-community-student@test.local',
  });
  const otherTrackToken = signToken({
    id: otherTrackStudent.id, email: 'general-community-student@test.local',
  });

  const offeringsResponse = await fetch(`${baseUrl}/api/teachers/me/offerings`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      offerings: [
        { stage: 'secondary_1', track: 'azhar', subject: 'Physics' },
        { stage: 'secondary_1', track: 'general', subject: 'Physics' },
      ],
    }),
  });
  assert.equal(offeringsResponse.status, 200, await offeringsResponse.clone().text());
  assert.equal((await get('SELECT role FROM users WHERE id=?', [teacher.id])).role, 'teacher');
  const tooManySubjectsResponse = await fetch(`${baseUrl}/api/teachers/me/offerings`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      offerings: ['Arabic', 'Math', 'Physics'].map((subject) => ({
        stage: 'secondary_1',
        track: 'azhar',
        subject,
      })),
    }),
  });
  assert.equal(tooManySubjectsResponse.status, 400);
  assert.match((await tooManySubjectsResponse.json()).error, /الحد الأقصى مادتان لكل مدرس/);
  const createdCommunityCount = await get(
    'SELECT COUNT(*) AS count FROM communities WHERE owner_teacher_id=? AND type=?',
    [teacher.id, 'teacher_room'],
  );
  assert.equal(createdCommunityCount.count, 2);

  const azharCommunity = await get(
    'SELECT * FROM communities WHERE owner_teacher_id=? AND track=? AND type=?',
    [teacher.id, 'azhar', 'teacher_room'],
  );
  assert.ok(azharCommunity);
  assert.equal(azharCommunity.visibility, 'open');
  const firstRoomId = azharCommunity.id;
  const roomsResponse = await fetch(`${baseUrl}/api/teachers/me/communities`, {
    headers: { Authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(roomsResponse.status, 200);
  const { communities: teacherRooms } = await roomsResponse.json();
  assert.equal(teacherRooms.length, 2);
  assert.equal(teacherRooms.find((room) => room.track === 'azhar').id, firstRoomId);

  const ownerCommunitiesResponse = await fetch(`${baseUrl}/api/communities`, {
    headers: { Authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(ownerCommunitiesResponse.status, 200, await ownerCommunitiesResponse.clone().text());
  const { communities: ownerCommunities } = await ownerCommunitiesResponse.json();
  assert.equal(ownerCommunities.filter((community) => community.ownerTeacherId === teacher.id).length, 2);

  const matchingRoomsResponse = await fetch(`${baseUrl}/api/communities`, {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  const { communities: matchingRooms } = await matchingRoomsResponse.json();
  assert.ok(matchingRooms.some((room) => room.id === firstRoomId && !room.isMember));
  const quickJoin = await fetch(`${baseUrl}/api/communities/${firstRoomId}/join`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal(quickJoin.status, 200);

  const updateRoom = await fetch(`${baseUrl}/api/communities/${firstRoomId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: 'Community teacher · Physics · Grade 10', description: 'Updated teacher room' }),
  });
  assert.equal(updateRoom.status, 200, await updateRoom.clone().text());
  const studentRoomEdit = await fetch(`${baseUrl}/api/communities/${firstRoomId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${memberStudentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: 'Student edit attempt' }),
  });
  assert.equal(studentRoomEdit.status, 403);

  const roomPost = await fetch(`${baseUrl}/api/communities/${firstRoomId}/posts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Physics lesson',
      body: 'A short explanation for students.',
      linkUrl: 'https://example.test/lesson',
    }),
  });
  assert.equal(roomPost.status, 201, await roomPost.clone().text());
  const initRoomPostUpload = await fetch(`${baseUrl}/api/uploads/init`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      purpose: 'community_post',
      communityId: firstRoomId,
      messageId: 'room-post-attachment',
      fileName: 'lesson.txt',
      mimeType: 'text/plain',
      fileSize: 5,
    }),
  });
  assert.equal(initRoomPostUpload.status, 201, await initRoomPostUpload.clone().text());
  const { uploadId: roomPostUploadId } = await initRoomPostUpload.json();
  const roomPostChunk = await fetch(`${baseUrl}/api/uploads/${roomPostUploadId}/chunks/0`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/octet-stream',
      'Content-Range': 'bytes 0-4/5',
    },
    body: Buffer.from('hello'),
  });
  assert.equal(roomPostChunk.status, 200, await roomPostChunk.clone().text());
  const completeRoomPostUpload = await fetch(`${baseUrl}/api/uploads/${roomPostUploadId}/complete`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(completeRoomPostUpload.status, 200, await completeRoomPostUpload.clone().text());
  const attachedPost = await fetch(`${baseUrl}/api/communities/${firstRoomId}/posts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: 'Attached lesson', attachmentId: roomPostUploadId }),
  });
  assert.equal(attachedPost.status, 201, await attachedPost.clone().text());
  const roomPostsResponse = await fetch(`${baseUrl}/api/communities/${firstRoomId}/posts`, {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal(roomPostsResponse.status, 200);
  const deniedRoomPosts = await fetch(`${baseUrl}/api/communities/${firstRoomId}/posts`, {
    headers: { Authorization: `Bearer ${otherTrackToken}` },
  });
  assert.equal(deniedRoomPosts.status, 403);
  const roomPosts = (await roomPostsResponse.json()).posts;
  assert.ok(roomPosts.some((post) => post.title === 'Physics lesson'));
  const { id: attachedPostId } = await attachedPost.json();
  const attachedLessonPost = roomPosts.find((post) => post.id === attachedPostId);
  assert.ok(attachedLessonPost?.attachment_url);
  const allowedRoomAttachment = await fetch(new URL(attachedLessonPost.attachment_url, baseUrl), {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal(allowedRoomAttachment.status, 200);
  const deniedRoomAttachment = await fetch(new URL(attachedLessonPost.attachment_url, baseUrl), {
    headers: { Authorization: `Bearer ${otherTrackToken}` },
  });
  assert.equal(deniedRoomAttachment.status, 403);

  const quizResponse = await fetch(`${baseUrl}/api/communities/${firstRoomId}/quizzes`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Physics quick quiz',
      questions: [{
        prompt: 'What is the unit of force?',
        options: ['Newton', 'Joule'],
        correctAnswer: 0,
      }],
    }),
  });
  assert.equal(quizResponse.status, 201, await quizResponse.clone().text());
  const quizId = (await quizResponse.json()).id;
  const quizView = await fetch(`${baseUrl}/api/quizzes/${quizId}`, {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal(quizView.status, 200);
  const quizData = await quizView.json();
  const quizSubmission = await fetch(`${baseUrl}/api/quizzes/${quizId}/submissions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memberStudentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      answers: [{ questionId: quizData.questions[0].id, answer: 0 }],
    }),
  });
  assert.equal(quizSubmission.status, 201, await quizSubmission.clone().text());
  assert.equal((await quizSubmission.json()).score, 100);
  const quizResults = await fetch(`${baseUrl}/api/communities/${firstRoomId}/quizzes`, {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal((await quizResults.json()).quizzes[0].my_score, 100);

  const otherTrackResponse = await fetch(`${baseUrl}/api/communities/${azharCommunity.id}`, {
    headers: { Authorization: `Bearer ${otherTrackToken}` },
  });
  assert.equal(otherTrackResponse.status, 404);
  const inviteMismatch = await fetch(`${baseUrl}/api/communities/${azharCommunity.id}/invites`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ studentId: otherTrackStudent.id }),
  });
  assert.equal(inviteMismatch.status, 400);

  const discoveryResponse = await fetch(
    `${baseUrl}/api/teachers/discover?stage=secondary_1&track=azhar&subject=Physics`,
    { headers: { Authorization: `Bearer ${teacherToken}` } },
  );
  assert.equal(discoveryResponse.status, 200);
  const { students: discovered } = await discoveryResponse.json();
  assert.deepEqual(discovered.map((student) => student.id), [memberStudent.id]);

  const inviteResponse = await fetch(`${baseUrl}/api/communities/${azharCommunity.id}/invites`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ studentId: memberStudent.id }),
  });
  assert.equal(inviteResponse.status, 201);
  const invite = await get(
    'SELECT id FROM community_invites WHERE community_id=? AND student_id=?',
    [azharCommunity.id, memberStudent.id],
  );
  const acceptInvite = await fetch(`${baseUrl}/api/communities/invites/${invite.id}/respond`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memberStudentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ decision: 'accepted' }),
  });
  assert.equal(acceptInvite.status, 200, await acceptInvite.clone().text());

  const teacherPageEndpoints = [
    '/api/teachers/me/communities',
    '/api/teachers/me/roster',
    '/api/teachers/discover?stage=secondary_1&track=azhar&subject=Physics',
    '/api/communities/invites/mine',
    `/api/communities/${azharCommunity.id}/questions`,
    `/api/communities/${azharCommunity.id}/quizzes`,
    `/api/communities/${azharCommunity.id}/quiz-stats`,
    `/api/communities/${azharCommunity.id}/posts`,
    `/api/communities/${azharCommunity.id}/lectures`,
    `/api/communities/${azharCommunity.id}/live-sessions`,
    `/api/communities/${azharCommunity.id}/attendance`,
  ];
  for (const endpoint of teacherPageEndpoints) {
    const response = await fetch(`${baseUrl}${endpoint}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.notEqual(response.status, 404, `${endpoint} must be registered: ${await response.clone().text()}`);
    assert.equal(response.status, 200, `${endpoint}: ${await response.clone().text()}`);
  }

  const leaderboardResponse = await fetch(
    `${baseUrl}/api/teachers/leaderboard?stage=secondary_1&track=azhar&subject=Physics`,
    { headers: { Authorization: `Bearer ${memberStudentToken}` } },
  );
  assert.equal(leaderboardResponse.status, 200);
  const { teachers: rankedTeachers } = await leaderboardResponse.json();
  const rankedTeacher = rankedTeachers.find((entry) => entry.id === teacher.id);
  assert.ok(rankedTeacher);
  assert.equal(rankedTeacher.activeStudents, 1);
  assert.ok(rankedTeacher.rooms.some((room) => room.id === firstRoomId));
  assert.ok(rankedTeacher.scoreBreakdown.activeStudents > 0);

  const publicLeaderboardResponse = await fetch(
    `${baseUrl}/api/teachers/leaderboard?stage=secondary_1&track=azhar&subject=Physics`,
  );
  assert.equal(publicLeaderboardResponse.status, 200);
  const { teachers: publicRankedTeachers } = await publicLeaderboardResponse.json();
  const publicRankedTeacher = publicRankedTeachers.find((entry) => entry.id === teacher.id);
  assert.ok(publicRankedTeacher);
  assert.equal(publicRankedTeacher.rooms.some((room) => room.isMember), false);

  const founderDiscovery = await fetch(
    `${baseUrl}/api/teachers/discover?stage=secondary_1&track=azhar&subject=Physics`,
    { headers: { Authorization: `Bearer ${founderToken}` } },
  );
  assert.equal(founderDiscovery.status, 200);
  assert.ok(await get(
    `SELECT id FROM audit_logs WHERE actor_id=? AND action='founder_student_discovery'`,
    [founderId],
  ));
  const founderCommunityAccess = await fetch(`${baseUrl}/api/communities/${azharCommunity.id}`, {
    headers: { Authorization: `Bearer ${founderToken}` },
  });
  assert.equal(founderCommunityAccess.status, 200);
  assert.ok(await get(
    `SELECT id FROM audit_logs WHERE actor_id=? AND action='founder_community_access'`,
    [founderId],
  ));

  const initUpload = await fetch(`${baseUrl}/api/uploads/init`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memberStudentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      purpose: 'community_question',
      communityId: azharCommunity.id,
      messageId: 'question-attachment-test',
      fileName: 'question.txt',
      mimeType: 'text/plain',
      fileSize: 5,
    }),
  });
  assert.equal(initUpload.status, 201, await initUpload.clone().text());
  const { uploadId } = await initUpload.json();
  const chunk = await fetch(`${baseUrl}/api/uploads/${uploadId}/chunks/0`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memberStudentToken}`,
      'Content-Type': 'application/octet-stream',
      'Content-Range': 'bytes 0-4/5',
    },
    body: Buffer.from('hello'),
  });
  assert.equal(chunk.status, 200, await chunk.clone().text());
  const completed = await fetch(`${baseUrl}/api/uploads/${uploadId}/complete`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal(completed.status, 200, await completed.clone().text());

  const questionResponse = await fetch(`${baseUrl}/api/communities/${azharCommunity.id}/questions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memberStudentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Question with attachment',
      body: 'Please explain this question.',
      subject: 'Physics',
      attachmentId: uploadId,
    }),
  });
  assert.equal(questionResponse.status, 201, await questionResponse.clone().text());
  const questionList = await fetch(`${baseUrl}/api/communities/${azharCommunity.id}/questions`, {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  const { questions } = await questionList.json();
  assert.equal(questions[0].attachment_name, 'question.txt');
  const attachmentUrl = new URL(questions[0].attachment_url, baseUrl);
  const allowedAttachment = await fetch(attachmentUrl, {
    headers: { Authorization: `Bearer ${memberStudentToken}` },
  });
  assert.equal(allowedAttachment.status, 200);
  const deniedAttachment = await fetch(attachmentUrl, {
    headers: { Authorization: `Bearer ${otherTrackToken}` },
  });
  assert.equal(deniedAttachment.status, 403);

  const liveSession = await run(
    `INSERT INTO live_sessions(community_id,host_teacher_id,title,room_token_hash,status,created_at)
     VALUES(?,?,?,'test-hash','live',?)`,
    [azharCommunity.id, teacher.id, 'Members only', now],
  );
  const deniedJoin = await fetch(`${baseUrl}/api/live-sessions/${liveSession.id}/join`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${otherTrackToken}` },
  });
  assert.equal(deniedJoin.status, 403);

  const lectureIds = [];
  for (let strike = 0; strike < 3; strike += 1) {
    const lecture = await run(
      `INSERT INTO lectures(community_id,teacher_id,title,starts_at,created_at)
       VALUES(?,?,?,?,?)`,
      [azharCommunity.id, teacher.id, `Strike ${strike + 1}`, now, now],
    );
    lectureIds.push(lecture.id);
    const attendanceResponse = await fetch(`${baseUrl}/api/lectures/${lecture.id}/attendance`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${teacherToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ records: [{ userId: memberStudent.id, status: 'absent' }] }),
    });
    assert.equal(attendanceResponse.status, 200, await attendanceResponse.clone().text());
  }
  const suspended = await get('SELECT account_status,is_active FROM users WHERE id=?', [memberStudent.id]);
  assert.equal(suspended.account_status, 'suspended_attendance');
  assert.equal(suspended.is_active, 0);

  const excused = await fetch(`${baseUrl}/api/attendance/${memberStudent.id}/excuse`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ lectureId: lectureIds[0], reason: 'Internet outage appeal' }),
  });
  assert.equal(excused.status, 200, await excused.clone().text());
  const reinstated = await get('SELECT account_status,is_active FROM users WHERE id=?', [memberStudent.id]);
  assert.equal(reinstated.account_status, 'active');
  assert.equal(reinstated.is_active, 1);
});

test('startup backfill creates one room per approved teacher offering and is repeat-safe', async () => {
  const createdAt = new Date().toISOString();
  const teacher = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      teacher_approval_status,created_at)
     VALUES(?,?,?,1,1,'teacher','teacher','approved',?)`,
    ['Backfill teacher', 'backfill-teacher@test.local', 'not-used', createdAt],
  );
  await run(
    'INSERT INTO teacher_offerings(teacher_id,stage,track,subject) VALUES(?,?,?,?)',
    [teacher.id, 'primary_4', 'general', 'Science'],
  );
  const created = await provisionApprovedTeacherCommunities();
  assert.equal(created.length, 1);
  const repeated = await provisionApprovedTeacherCommunities();
  assert.equal(repeated.length, 0);
  const rooms = await get(
    'SELECT COUNT(*) AS count FROM communities WHERE owner_teacher_id=? AND type=?',
    [teacher.id, 'teacher_room'],
  );
  assert.equal(rooms.count, 1);
});

test('Egypt phone normalization and WhatsApp verification enforce attempts and per-phone limits', async () => {
  assert.equal(normalizePhone('+20', '01012345678'), '+201012345678');
  assert.equal(normalizePhone(undefined, '01012345678'), '+201012345678');
  assert.equal(normalizePhone('+20', '01912345678'), null);
  assert.equal(normalizePhone('+999', '1012345678'), null);

  const now = new Date().toISOString();
  const phoneUser = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      student_phone_e164,created_at)
     VALUES(?,?,?,0,1,'user','student','+201012345678',?)`,
    ['WhatsApp verification student', 'whatsapp-student@test.local', 'not-used', now],
  );
  const request = async () => fetch(`${baseUrl}/api/auth/whatsapp-otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'whatsapp-student@test.local' }),
  });
  let latestCode = '';
  const originalInfo = console.info;
  const developmentOtpLogs = [];
  console.info = (...args) => {
    if (String(args[0]).startsWith('[DEV WhatsApp OTP] ')) {
      developmentOtpLogs.push(String(args[0]).slice('[DEV WhatsApp OTP] '.length));
      return;
    }
    originalInfo(...args);
  };
  try {
    for (let index = 0; index < 3; index += 1) {
      const response = await request();
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json();
      assert.equal(body.developmentMode, true);
      assert.equal(Object.prototype.hasOwnProperty.call(body, 'devCode'), false);
    }
  } finally {
    console.info = originalInfo;
  }
  latestCode = developmentOtpLogs[developmentOtpLogs.length - 1];
  assert.equal(developmentOtpLogs.length, 3);
  assert.match(latestCode, /^\d{6}$/);
  const blockedRequest = await request();
  assert.equal(blockedRequest.status, 429);

  const badCode = await fetch(`${baseUrl}/api/auth/whatsapp-otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'whatsapp-student@test.local',
      code: latestCode === '999999' ? '000000' : '999999',
    }),
  });
  assert.equal(badCode.status, 401);
  const verify = await fetch(`${baseUrl}/api/auth/whatsapp-otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'whatsapp-student@test.local', code: latestCode }),
  });
  assert.equal(verify.status, 202);
  const verified = await get(
    'SELECT phone_verified FROM users WHERE id=?',
    [phoneUser.id],
  );
  assert.equal(verified.phone_verified, 1);

  let linkCode = '';
  console.info = (...args) => {
    if (String(args[0]).startsWith('[DEV WhatsApp OTP] ')) {
      linkCode = String(args[0]).slice('[DEV WhatsApp OTP] '.length);
      return;
    }
    originalInfo(...args);
  };
  let linkResponse;
  try {
    linkResponse = await fetch(`${baseUrl}/api/auth/whatsapp-otp/link/request`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userBToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ countryCode: '+20', phoneNumber: '01112345678' }),
    });
  } finally {
    console.info = originalInfo;
  }
  assert.equal(linkResponse.status, 200, await linkResponse.clone().text());
  const linkRequestBody = await linkResponse.json();
  assert.equal(linkRequestBody.phone, '+201112345678');
  assert.equal(linkRequestBody.developmentMode, true);
  assert.equal(Object.prototype.hasOwnProperty.call(linkRequestBody, 'devCode'), false);
  assert.match(linkCode, /^\d{6}$/);

  const rejectedLinkCode = await fetch(`${baseUrl}/api/auth/whatsapp-otp/link/verify`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userBToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      phone: linkRequestBody.phone,
      code: linkCode === '999999' ? '000000' : '999999',
    }),
  });
  assert.equal(rejectedLinkCode.status, 401);
  assert.equal((await get('SELECT student_phone_e164 FROM users WHERE id=?', [userBId])).student_phone_e164, null);
  const confirmLink = await fetch(`${baseUrl}/api/auth/whatsapp-otp/link/verify`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userBToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ phone: linkRequestBody.phone, code: linkCode }),
  });
  assert.equal(confirmLink.status, 200, await confirmLink.clone().text());
  assert.equal((await get('SELECT student_phone_e164,phone_verified FROM users WHERE id=?', [userBId])).student_phone_e164, '+201112345678');
  assert.equal((await get('SELECT phone_verified FROM users WHERE id=?', [userBId])).phone_verified, 1);
});

test('approved teachers can attach a lesson for review using authenticated chunk uploads', async () => {
  const now = new Date().toISOString();
  const teacher = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      education_stage,teacher_approval_status,created_at)
     VALUES(?,?,?,1,1,'teacher','teacher','secondary_1','approved',?)`,
    ['Lesson teacher', 'lesson-teacher@test.local', 'not-used-in-test', now],
  );
  const teacherToken = signToken({ id: teacher.id, email: 'lesson-teacher@test.local' });
  const headers = {
    Authorization: `Bearer ${teacherToken}`,
    'Content-Type': 'application/json',
  };
  const forbidden = await fetch(`${baseUrl}/api/uploads/init`, {
    method: 'POST',
    headers: { ...headers, Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      purpose: 'teacher_post', messageId: 'draft-1',
      fileName: 'lesson.txt', mimeType: 'text/plain', fileSize: 5,
    }),
  });
  assert.equal(forbidden.status, 403);

  const invalidMime = await fetch(`${baseUrl}/api/uploads/init`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      purpose: 'teacher_post', messageId: 'draft-2',
      fileName: 'lesson.html', mimeType: 'text/html', fileSize: 5,
    }),
  });
  assert.equal(invalidMime.status, 400);

  const initialized = await fetch(`${baseUrl}/api/uploads/init`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      purpose: 'teacher_post', messageId: 'draft-3',
      fileName: 'lesson.txt', mimeType: 'text/plain', fileSize: 5,
    }),
  });
  assert.equal(initialized.status, 201);
  const { uploadId } = await initialized.json();
  const uploaded = await fetch(`${baseUrl}/api/uploads/${uploadId}/chunks/0`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacherToken}`,
      'Content-Type': 'application/octet-stream',
      'Content-Range': 'bytes 0-4/5',
    },
    body: new TextEncoder().encode('hello'),
  });
  assert.equal(uploaded.status, 200);
  const completed = await fetch(`${baseUrl}/api/uploads/${uploadId}/complete`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(completed.status, 200);

  const created = await fetch(`${baseUrl}/api/teacher-space/posts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ title: 'Algebra lesson', body: '', attachmentId: uploadId }),
  });
  assert.equal(created.status, 201);
  const createdPost = await created.json();
  const ownPosts = await fetch(`${baseUrl}/api/teacher-space/posts`, {
    headers: { Authorization: `Bearer ${teacherToken}` },
  });
  const ownPost = (await ownPosts.json()).posts.find((post) => post.id === createdPost.id);
  assert.equal(ownPost.status, 'pending');
  assert.match(ownPost.resourceUrl, /^\/uploads\//);

  const otherPosts = await fetch(`${baseUrl}/api/teacher-space/posts`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal((await otherPosts.json()).posts.some((post) => post.title === 'Algebra lesson'), false);

  const fileResponse = await fetch(new URL(ownPost.resourceUrl, baseUrl));
  const fileUrl = new URL(ownPost.resourceUrl, baseUrl);
  const localFile = path.join(process.env.UPLOAD_DIR, path.basename(fileUrl.pathname));
  assert.ok(fs.existsSync(localFile), localFile);
  const fileBody = await fileResponse.text();
  assert.equal(fileResponse.status, 200, `${fileBody} ${fileUrl}`);
  assert.equal(fileBody, 'hello');
});

test('AI tutor attachment lookup enforces owner isolation before contacting Gemini', async () => {
  const attachmentId = 'private-tutor-attachment';
  const createdAt = new Date().toISOString();
  await run(
    `INSERT INTO attachments(
      id,user_id,education_stage,message_id,purpose,file_name,mime_type,file_size,
      uploaded_bytes,storage_path,status,created_at,updated_at
    ) VALUES(?,?,?,'private-request','tutor','private.pdf','application/pdf',5,5,
      '/uploads/private.pdf','ready',?,?)`,
    [attachmentId, userBId, 'secondary_1', createdAt, createdAt],
  );
  const response = await fetch(`${baseUrl}/api/tutor`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userAToken}`,
    },
    body: JSON.stringify({ question: 'Analyze this', attachmentId }),
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, 'المرفق غير موجود أو غير متاح لمرحلتك');
});

test('AI tutor attempts a general response even when the student has no library sources', async () => {
  const originalFetch = global.fetch;
  const attemptedModels = [];
  global.fetch = async (input, options) => {
    const url = String(input);
    if (!url.startsWith('https://generativelanguage.googleapis.com/')) {
      return originalFetch(input, options);
    }
    const model = url.match(/\/models\/([^:]+):generateContent/)?.[1];
    attemptedModels.push(model);
    if (['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-4-hydrogen'].includes(model)) {
      return new Response('{}', { status: 503, headers: { 'retry-after': '0' } });
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'Hello! I can help with that.' }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    for (const token of [userAToken, supervisorToken]) {
      const response = await fetch(`${baseUrl}/api/tutor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: 'Hello', mode: 'explain' }),
      });
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json();
      assert.equal(body.answer, 'Hello! I can help with that.');
      assert.deepEqual(body.sources, []);
      assert.equal(body.provider, 'google-gemini');
      assert.equal(body.modelUsed, 'gemini-3.1-flash-lite');
      assert.equal(body.isFallback, true);
    }
  } finally {
    global.fetch = originalFetch;
  }
  assert.equal(attemptedModels.filter((model) => model === 'gemini-3.6-flash').length, 2);
  assert.equal(attemptedModels.filter((model) => model === 'gemini-4-hydrogen').length, 2);
  assert.equal(attemptedModels.filter((model) => model === 'gemini-3.1-flash-lite').length, 2);
});

test('AI tutor stops after a deduplicated bounded model chain and returns a structured 503', async () => {
  const originalFetch = global.fetch;
  const attemptedModels = [];
  global.fetch = async (input, options) => {
    const url = String(input);
    if (!url.startsWith('https://generativelanguage.googleapis.com/')) {
      return originalFetch(input, options);
    }
    attemptedModels.push(url.match(/\/models\/([^:]+):generateContent/)?.[1]);
    return new Response('{}', { status: 503, headers: { 'retry-after': '0' } });
  };
  try {
    const response = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ question: 'Explain this', mode: 'explain' }),
    });
    assert.equal(response.status, 503, await response.clone().text());
    const body = await response.json();
    assert.equal(body.error, 'MODEL_UNAVAILABLE');
    assert.deepEqual(body.triedModels, [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
    ]);
    assert.equal(body.retryAfterSeconds, 1);
  } finally {
    global.fetch = originalFetch;
  }
  assert.deepEqual(attemptedModels, [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
});

test('AI tutor SSE stream emits ordered request-scoped chunks and model metadata', async () => {
  const originalFetch = global.fetch;
  const answer = 'هذه إجابة طويلة للاختبار '.repeat(8);
  global.fetch = async (input, options) => {
    if (!String(input).startsWith('https://generativelanguage.googleapis.com/')) {
      return originalFetch(input, options);
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: answer }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const response = await fetch(`${baseUrl}/api/tutor/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ requestId: 'stream-test-1', question: 'Explain this' }),
    });
    assert.equal(response.status, 200, await response.clone().text());
    assert.match(response.headers.get('content-type'), /text\/event-stream/);
    const events = (await response.text()).trim().split('\n\n').map((entry) => {
      const event = entry.match(/^event: (.+)$/m)?.[1];
      const data = JSON.parse(entry.match(/^data: (.+)$/m)?.[1] || '{}');
      return { event, data };
    });
    const chunks = events.filter((entry) => entry.event === 'chunk');
    assert.ok(chunks.length > 1);
    assert.ok(chunks.every((entry) => entry.data.requestId === 'stream-test-1'));
    assert.equal(chunks.map((entry) => entry.data.chunk).join(''), answer.trim());
    assert.equal(events.at(-1).event, 'done');
    assert.equal(events.at(-1).data.modelUsed, 'gemini-3.8-flash');
  } finally {
    global.fetch = originalFetch;
  }
});

test('resource library shows review states only to their creator or administrators', async () => {
  const createdAt = new Date().toISOString();
  const teacherEmail = 'approved-teacher@test.local';
  const teacher = await run(
    `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,
      education_stage,teacher_approval_status,created_at)
     VALUES(?,?,?,1,1,'teacher','teacher','secondary_1','approved',?)`,
    ['Approved teacher', teacherEmail, 'not-used-in-test', createdAt],
  );
  const teacherToken = signToken({ id: teacher.id, email: teacherEmail });
  const resources = [
    ['Approved same-stage', 'approved', 'secondary_1', userBId],
    ['Approved other-stage', 'approved', 'secondary_2', userBId],
    ['Pending from another creator', 'pending', 'secondary_1', userBId],
    ['Rejected from another creator', 'rejected', 'secondary_1', userBId],
    ['Teacher pending', 'pending', 'secondary_1', teacher.id],
    ['Teacher rejected', 'rejected', 'secondary_1', teacher.id],
  ];
  for (const [title, status, stage, creatorId] of resources) {
    await run(
      `INSERT INTO resources(title,description,subject,resource_type,education_stage,content,
        status,created_by,created_at)
       VALUES(?,'','Science','summary',?,'',?,?,?)`,
      [title, stage, status, creatorId, createdAt],
    );
  }

  async function getResources(token, search = '') {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    const response = await fetch(`${baseUrl}/api/resources${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    return (await response.json()).resources;
  }

  const studentResources = await getResources(userAToken);
  const studentTitles = studentResources.map((resource) => resource.title).sort();
  assert.deepEqual(studentTitles, ['Approved same-stage']);
  const searchedTitles = (await getResources(userAToken, 'APPROVED')).map((resource) => resource.title);
  assert.deepEqual(searchedTitles, ['Approved same-stage']);

  const teacherTitles = (await getResources(teacherToken)).map((resource) => resource.title).sort();
  assert.deepEqual(teacherTitles, [
    'Approved other-stage',
    'Approved same-stage',
    'Teacher pending',
    'Teacher rejected',
  ]);

  const supervisorTitles = (await getResources(supervisorToken)).map((resource) => resource.title).sort();
  assert.deepEqual(supervisorTitles, resources.map(([title]) => title).sort());
});

test('user language preferences accept language tags and reject malformed values', async () => {
  const updated = await fetch(`${baseUrl}/api/users/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ language: 'zh-CN' }),
  });

  test('student directory and direct chats are restricted to the same education stage', async () => {
    const hash = await bcrypt.hash('TestPassword123!', 4);
    const created = await run(
      `INSERT INTO users(name,email,password_hash,email_verified,is_active,role,account_type,education_stage,created_at)
       VALUES(?,?,?,1,1,'user','student','secondary_2',?)`,
      ['Dana', 'dana@test.local', hash, new Date().toISOString()],
    );
    const directory = await fetch(`${baseUrl}/api/users?search=`, {
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    assert.equal(directory.status, 200);
    const directoryUsers = (await directory.json()).users;
    assert.equal(directoryUsers.some((entry) => entry.id === created.id), false);

    const direct = await fetch(`${baseUrl}/api/chats/direct`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ userId: created.id }),
    });
    assert.equal(direct.status, 403);
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).user.language, 'zh-CN');

  const invalid = await fetch(`${baseUrl}/api/users/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ language: 'not a language' }),
  });
  assert.equal(invalid.status, 400);
});

test('devices API rejects private/identity keys and never exposes them', async () => {
  const bad = await fetch(`${baseUrl}/api/devices/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ publicKey: 'PUB_KEY_1', identityKey: 'SHOULD_BE_REJECTED' }),
  });
  assert.equal(bad.status, 400);

  const ok = await fetch(`${baseUrl}/api/devices/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ publicKey: 'PUB_KEY_1', deviceName: 'Test Phone' }),
  });
  assert.equal(ok.status, 201);

  const list = await fetch(`${baseUrl}/api/devices/${userAId}`, {
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(list.status, 200);
  const body = await list.json();
  assert.equal(body.devices.length, 1);
  assert.equal(body.devices[0].public_key, 'PUB_KEY_1');
  assert.equal('identity_key' in body.devices[0], false);
});

test('message queue enforces chat membership', async () => {
  const forbidden = await fetch(`${baseUrl}/api/messages/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ recipientId: userBId, chatId: otherChatId, encryptedPayload: 'abc' }),
  });
  assert.equal(forbidden.status, 403);
});

test('messages enforce length limit and same-chat replyTo validation', async () => {
  const tooLong = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ text: 'a'.repeat(4001) }),
  });
  assert.equal(tooLong.status, 400);

  const crossChatReply = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ text: 'hello', replyTo: otherMessageId }),
  });
  assert.equal(crossChatReply.status, 400);
});

test('direct chats return the other participant and messages through the REST contract', async () => {
  const repeatedChat = await fetch(`${baseUrl}/api/chats/direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ userId: userBId }),
  });
  assert.equal(repeatedChat.status, 200);
  assert.equal((await repeatedChat.json()).chat.id, chatId);

  const sent = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ text: 'Realtime contract check' }),
  });
  assert.equal(sent.status, 201);
  const { message } = await sent.json();

  const [aliceResponse, bobResponse] = await Promise.all([
    fetch(`${baseUrl}/api/chats`, { headers: { Authorization: `Bearer ${userAToken}` } }),
    fetch(`${baseUrl}/api/chats`, { headers: { Authorization: `Bearer ${userBToken}` } }),
  ]);
  const [aliceChats, bobChats] = await Promise.all([
    aliceResponse.json(),
    bobResponse.json(),
  ]);
  const aliceChat = aliceChats.chats.find((chat) => chat.id === chatId);
  const bobChat = bobChats.chats.find((chat) => chat.id === chatId);

  assert.equal(aliceChat.peer_id, userBId);
  assert.equal(aliceChat.peer_name, 'Bob');
  assert.equal(bobChat.peer_id, userAId);
  assert.equal(bobChat.peer_name, 'Alice');
  assert.equal(aliceChat.last_message, 'Realtime contract check');
  assert.equal(bobChat.last_message, 'Realtime contract check');

  const seenResponse = await fetch(`${baseUrl}/api/chats/${chatId}/seen`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(seenResponse.status, 200);
  assert.ok((await seenResponse.json()).messageIds.includes(message.id));

  const nonMemberSeen = await fetch(`${baseUrl}/api/chats/${otherChatId}/seen`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(nonMemberSeen.status, 403);

  const readMessagesResponse = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  const readMessages = await readMessagesResponse.json();
  assert.equal(readMessages.messages.find((item) => item.id === message.id).status, 'seen');
});

test('admin chat review is rank-gated and message deletion is only available to admins', async () => {
  const denied = await fetch(`${baseUrl}/api/admin/chats`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(denied.status, 403);

  const directoryResponse = await fetch(`${baseUrl}/api/admin/chats?search=alice`, {
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assert.equal(directoryResponse.status, 200);
  const directory = await directoryResponse.json();
  assert.ok(directory.chats.some((chat) => chat.id === chatId));
  assert.ok(directory.chats.find((chat) => chat.id === chatId).participants.includes('Alice'));

  const messagesResponse = await fetch(
    `${baseUrl}/api/admin/chats/${chatId}/messages?search=Realtime%20contract`,
    { headers: { Authorization: `Bearer ${supervisorToken}` } },
  );
  assert.equal(messagesResponse.status, 200);
  const { messages } = await messagesResponse.json();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].text, 'Realtime contract check');

  const publicDelete = await fetch(`${baseUrl}/api/messages/${messages[0].id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(publicDelete.status, 403);

  const adminDelete = await fetch(`${baseUrl}/api/admin/messages/${messages[0].id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assert.equal(adminDelete.status, 200);
});

test('members can delete their own messages of any age, but not another member’s', async () => {
  const sentResponse = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ text: 'Owner deletion check' }),
  });
  assert.equal(sentResponse.status, 201);
  const { message } = await sentResponse.json();

  const forbidden = await fetch(`${baseUrl}/api/messages/${message.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(forbidden.status, 403);

  const deleted = await fetch(`${baseUrl}/api/messages/${message.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(deleted.status, 200);

  const messagesResponse = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  const { messages } = await messagesResponse.json();
  const deletedMessage = messages.find((item) => item.id === message.id);
  assert.equal(deletedMessage.is_deleted, 1);
  assert.equal(deletedMessage.text, 'تم حذف هذه الرسالة');

  const oldMessage = await run(
    'INSERT INTO messages(chat_id,sender_id,text,status,created_at) VALUES(?,?,?,?,?)',
    [chatId, userAId, 'Expired deletion check', 'sent', new Date(Date.now() - 49 * 60 * 60 * 1000).toISOString()],
  );
  const oldDelete = await fetch(`${baseUrl}/api/messages/${oldMessage.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(oldDelete.status, 200);
  const oldMessageResponse = await fetch(`${baseUrl}/api/chats/${chatId}/messages`, {
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  const oldMessages = await oldMessageResponse.json();
  assert.equal(oldMessages.messages.find((item) => item.id === oldMessage.id).is_deleted, 1);
  const bobChatsResponse = await fetch(`${baseUrl}/api/chats`, {
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  const bobChats = await bobChatsResponse.json();
  assert.equal(bobChats.chats.find((chat) => chat.id === chatId).unread_count, 0);
});

test('statuses, communities, and calls endpoints work end-to-end', async () => {
  const statusRes = await fetch(`${baseUrl}/api/statuses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ text: 'Hello 24h status!', backgroundColor: '#075e54' }),
  });
  assert.equal(statusRes.status, 201);
  const { status } = await statusRes.json();

  const viewRes = await fetch(`${baseUrl}/api/statuses/${status.id}/view`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(viewRes.status, 200);
  const viewed = await viewRes.json();
  assert.equal(viewed.viewsCount, 1);

  const memberStatusAdmin = await fetch(`${baseUrl}/api/admin/statuses`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(memberStatusAdmin.status, 403);
  const adminStatusesResponse = await fetch(`${baseUrl}/api/admin/statuses`, {
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assert.equal(adminStatusesResponse.status, 200);
  const adminStatuses = await adminStatusesResponse.json();
  assert.ok(adminStatuses.statuses.some((entry) => entry.id === status.id));

  const memberDeleteStatus = await fetch(`${baseUrl}/api/statuses/${status.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(memberDeleteStatus.status, 403);
  const adminDeleteStatus = await fetch(`${baseUrl}/api/admin/statuses/${status.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assert.equal(adminDeleteStatus.status, 200);

  const commRes = await fetch(`${baseUrl}/api/communities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ name: 'Tech Builders', description: 'Main hub' }),
  });
  assert.equal(commRes.status, 201);
  const { community } = await commRes.json();

  const groupRes = await fetch(`${baseUrl}/api/communities/${community.id}/chats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ name: 'Announcements Group' }),
  });
  assert.equal(groupRes.status, 201);
  const { chat: communityChat } = await groupRes.json();

  const groupCallRes = await fetch(`${baseUrl}/api/calls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ chatId: communityChat.id, type: 'audio' }),
  });
  assert.equal(groupCallRes.status, 400);

  const callRes = await fetch(`${baseUrl}/api/calls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ chatId, type: 'video' }),
  });
  assert.equal(callRes.status, 201);
  const { call } = await callRes.json();

  const unauthenticatedIceConfig = await fetch(`${baseUrl}/api/calls/ice-config`);
  assert.equal(unauthenticatedIceConfig.status, 401);
  const iceConfigResponse = await fetch(`${baseUrl}/api/calls/ice-config`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(iceConfigResponse.status, 200);
  assert.equal(iceConfigResponse.headers.get('cache-control'), 'no-store');
  const iceConfig = await iceConfigResponse.json();
  assert.ok(Array.isArray(iceConfig.iceServers) && iceConfig.iceServers.length > 0);
  assert.ok(iceConfig.iceServers.every((server) => server.urls));
  assert.equal(JSON.stringify(iceConfig).includes('TURN_SHARED_SECRET'), false);

  const callerAnswerRes = await fetch(`${baseUrl}/api/calls/${call.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ status: 'answered' }),
  });
  assert.equal(callerAnswerRes.status, 403);
  const calleeAnswerRes = await fetch(`${baseUrl}/api/calls/${call.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
    body: JSON.stringify({ status: 'answered' }),
  });
  assert.equal(calleeAnswerRes.status, 200);
  const calleeDeclineAfterAnswer = await fetch(`${baseUrl}/api/calls/${call.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
    body: JSON.stringify({ status: 'declined' }),
  });
  assert.equal(calleeDeclineAfterAnswer.status, 409);

  const memberCallsAdmin = await fetch(`${baseUrl}/api/admin/calls`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(memberCallsAdmin.status, 403);
  const adminCallsResponse = await fetch(`${baseUrl}/api/admin/calls`, {
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assert.equal(adminCallsResponse.status, 200);
  const adminCalls = await adminCallsResponse.json();
  assert.ok(adminCalls.calls.some((entry) => entry.id === call.id && entry.caller_name === 'Alice'));

  const endCallRes = await fetch(`${baseUrl}/api/calls/${call.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ status: 'ended', durationSeconds: 42 }),
  });
  assert.equal(endCallRes.status, 200);
  const ended = await endCallRes.json();
  assert.equal(ended.call.durationSeconds, 42);
});
