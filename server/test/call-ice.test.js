const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { buildIceServers } = require('../src/call-ice');

test('ICE configuration provides STUN and expiring user-scoped TURN credentials', () => {
  const config = buildIceServers({
    stunUrls: ['stun:stun.example.test:3478'],
    turnUrls: ['turn:turn.example.test:3478?transport=udp', 'turns:turn.example.test:5349'],
    turnSharedSecret: 'test-turn-shared-secret',
    turnCredentialTtlSeconds: 3600,
    userId: 42,
    nowSeconds: 1000,
  });

  const username = '4600:42';
  const credential = crypto
    .createHmac('sha1', 'test-turn-shared-secret')
    .update(username)
    .digest('base64');
  assert.deepEqual(config, [
    { urls: ['stun:stun.example.test:3478'] },
    {
      urls: ['turn:turn.example.test:3478?transport=udp', 'turns:turn.example.test:5349'],
      username,
      credential,
    },
  ]);
});

test('ICE configuration omits TURN when none is configured', () => {
  const config = buildIceServers({
    stunUrls: ['stun:stun.example.test:3478'],
    turnUrls: [],
    turnSharedSecret: '',
    turnCredentialTtlSeconds: 3600,
    userId: 42,
    nowSeconds: 1000,
  });

  assert.deepEqual(config, [{ urls: ['stun:stun.example.test:3478'] }]);
});
