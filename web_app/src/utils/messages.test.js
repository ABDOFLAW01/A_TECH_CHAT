import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeMessages } from './messages.js'

test('mergeMessages keeps realtime messages when a stale REST response arrives', () => {
  const realtimeMessage = {
    id: 2,
    chat_id: 7,
    text: 'live',
    status: 'delivered',
  }

  const result = mergeMessages(
    [realtimeMessage],
    [
      { id: 1, chat_id: 7, text: 'earlier', status: 'sent' },
      { id: '2', chat_id: 7, text: 'stale', status: 'sent' },
    ],
    7,
  )

  assert.deepEqual(result.map((message) => message.id), [1, 2])
  assert.equal(result[1].text, 'live')
  assert.equal(result[1].status, 'delivered')
})

test('mergeMessages ignores duplicate IDs and messages from another conversation', () => {
  const result = mergeMessages(
    [{ id: '1', chat_id: '7', text: 'first copy' }],
    [
      { id: 1, chat_id: 7, text: 'duplicate copy' },
      { id: 2, chat_id: 8, text: 'other conversation' },
    ],
    7,
  )

  assert.equal(result.length, 1)
  assert.equal(result[0].text, 'first copy')
})
