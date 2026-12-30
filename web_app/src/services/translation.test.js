import assert from 'node:assert/strict'
import test from 'node:test'
import { splitTranslationText } from '../utils/translationText.js'

test('message translation segments preserve Unicode text within MyMemory byte limits', () => {
  const text = `${'مرحباً بالعالم. '.repeat(60)}${'👩🏽‍💻'.repeat(80)}`
  const segments = splitTranslationText(text)
  const encoder = new TextEncoder()

  assert.ok(segments.length > 1)
  assert.equal(segments.join(''), text)
  assert.ok(segments.every((segment) => encoder.encode(segment).length <= 500))
})
