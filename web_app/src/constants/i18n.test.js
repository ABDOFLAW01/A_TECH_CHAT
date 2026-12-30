import assert from 'node:assert/strict'
import test from 'node:test'
import {
  LANGUAGE_CODES,
  normalizeLanguageCode,
  setUiTranslations,
  textDirection,
  uiText,
  uiTextPair,
} from './i18n.js'

test('language selection preserves supported regional tags and normalizes browser locales', () => {
  assert.equal(normalizeLanguageCode('es-MX'), 'es')
  assert.equal(normalizeLanguageCode('fil-PH'), 'tl')
  assert.equal(normalizeLanguageCode('zh-CN'), 'zh-CN')
  assert.equal(LANGUAGE_CODES.includes('zh-CN'), true)
})

test('text direction follows RTL language families', () => {
  assert.equal(textDirection('fa-IR'), 'rtl')
  assert.equal(textDirection('fr'), 'ltr')
})

test('UI labels use cached service translations when available', () => {
  setUiTranslations('fr', { Group: 'Groupe', Hello: 'Bonjour' })
  assert.equal(uiText('مجموعة', 'fr'), 'Groupe')
  assert.equal(uiTextPair('أهلاً', 'Hello', 'fr'), 'Bonjour')
})
