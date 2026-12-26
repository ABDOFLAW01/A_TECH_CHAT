const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atech-chat-test-'));
process.env.SQLITE_DB_PATH = path.join(tempDir, 'test.sqlite');
process.env.JWT_SECRET = 'test-secret-that-is-definitely-over-32-chars-long';
process.env.FOUNDER_EMAIL = 'founder@test.local';
process.env.GOOGLE_CLIENT_ID = '';

const { db, migrate, run } = require('../src/db');
const { server } = require('../src/index');
const { extensionForMime } = require('../src/upload');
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
  const supervisor = await run(
    "INSERT INTO users(name,email,password_hash,email_verified,is_active,role,created_at) VALUES(?,?,?,1,1,'supervisor',?)",
    ['Supervisor', 'supervisor@test.local', hash, now],
  );
  userAId = a.id;
  userBId = b.id;
  userAToken = signToken({ id: a.id, email: 'alice@test.local' });
  userBToken = signToken({ id: b.id, email: 'bob@test.local' });
  supervisorToken = signToken({ id: supervisor.id, email: 'supervisor@test.local' });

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
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /GOOGLE_CLIENT_ID/);
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => db.close(resolve));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('upload filenames and signed URLs validate properly', () => {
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
