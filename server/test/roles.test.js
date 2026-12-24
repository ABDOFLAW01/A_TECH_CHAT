const test = require('node:test');
const assert = require('node:assert/strict');
process.env.FOUNDER_EMAIL = 'founder@test.local';
const { FOUNDER_EMAIL, roleLevel, canAssignRole } = require('../src/roles');

test('role levels follow the configured hierarchy', () => {
  assert.equal(roleLevel('user'), 0);
  assert.equal(roleLevel('moderator'), 1);
  assert.equal(roleLevel('founder'), 8);
  assert.equal(roleLevel('unknown'), 0);
});

test('head of moderation can assign only moderator ranks', () => {
  const head = { id: 1, role: 'head_of_moderation' };
  const member = { id: 2, role: 'user' };
  assert.equal(canAssignRole(head, member, 'moderator'), true);
  assert.equal(canAssignRole(head, member, 'senior_moderator'), true);
  assert.equal(canAssignRole(head, member, 'supervisor'), false);
  assert.equal(canAssignRole(head, member, 'founder'), false);
});

test('only the founder can assign founder assistant, never founder', () => {
  const founder = { id: 1, role: 'founder' };
  const member = { id: 2, role: 'user' };
  assert.equal(canAssignRole(founder, member, 'founder_assistant'), true);
  assert.equal(canAssignRole(founder, member, 'founder'), false);
  assert.equal(FOUNDER_EMAIL, 'founder@test.local');
});

test('rank changes cannot target oneself or an equal/higher rank', () => {
  const assistant = { id: 1, role: 'administrative_assistant' };
  assert.equal(canAssignRole(assistant, assistant, 'moderator'), false);
  assert.equal(canAssignRole(assistant, { id: 2, role: 'founder_assistant' }, 'user'), false);
  assert.equal(canAssignRole(assistant, { id: 3, role: 'user' }, 'founder_assistant'), false);
});
