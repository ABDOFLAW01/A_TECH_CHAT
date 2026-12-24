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
  userAId = a.id;
  userBId = b.id;
  userAToken = signToken({ id: a.id, email: 'alice@test.local' });
  userBToken = signToken({ id: b.id, email: 'bob@test.local' });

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

  const callRes = await fetch(`${baseUrl}/api/calls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ chatId, type: 'video' }),
  });
  assert.equal(callRes.status, 201);
  const { call } = await callRes.json();

  const endCallRes = await fetch(`${baseUrl}/api/calls/${call.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ status: 'ended', durationSeconds: 42 }),
  });
  assert.equal(endCallRes.status, 200);
  const ended = await endCallRes.json();
  assert.equal(ended.call.durationSeconds, 42);
});
