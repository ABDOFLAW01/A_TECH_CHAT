import { api } from './api'
import {
  getUiTranslation,
  getUiTranslationSources,
  setUiTranslations,
} from '../constants/i18n'
import { splitTranslationText } from '../utils/translationText'

const pendingUiTranslations = new Map()
const UI_BATCH_SIZE = 25
const UI_CONCURRENCY = 2

export async function translateText(text, targetLanguage, sourceLanguage = 'autodetect') {
  const segments = splitTranslationText(text).map((segment, index) => {
    if (!segment.trim()) return { id: index, leading: segment, trailing: '', content: '' }
    const leading = segment.match(/^\s*/u)?.[0] || ''
    const trailing = segment.match(/\s*$/u)?.[0] || ''
    const content = segment.slice(leading.length, segment.length - trailing.length || undefined)
    return { id: index, leading, trailing, content }
  })
  const translatedSegments = new Array(segments.length)

  for (let index = 0; index < segments.length; index += UI_BATCH_SIZE) {
    const batch = segments.slice(index, index + UI_BATCH_SIZE)
    const translatable = batch.filter(({ content }) => content)
    if (!translatable.length) {
      batch.forEach((segment) => {
        translatedSegments[segment.id] = `${segment.leading}${segment.trailing}`
      })
      continue
    }
    const { data } = await api.post('/api/translate', {
      targetLanguage,
      items: translatable.map(({ id, content }) => ({
        id,
        text: content,
        sourceLanguage,
      })),
    })
    const results = new Map(data.translations.map((item) => [item.id, item]))
    for (const segment of batch) {
      const result = results.get(segment.id)
      if (!segment.content) {
        translatedSegments[segment.id] = `${segment.leading}${segment.trailing}`
      } else if (typeof result?.translatedText === 'string') {
        translatedSegments[segment.id] = `${segment.leading}${result.translatedText}${segment.trailing}`
      } else {
        throw new Error('The translation service returned an incomplete result.')
      }
    }
  }

  return { translatedText: translatedSegments.join('') }
}

export async function loadUiTranslations(language) {
  if (!language || language === 'ar') return

  const inFlight = pendingUiTranslations.get(language) || new Set()
  pendingUiTranslations.set(language, inFlight)
  const missing = getUiTranslationSources(language).filter((source) =>
    !getUiTranslation(language, source) && !inFlight.has(source),
  )
  if (!missing.length) return

  const batches = []
  for (let index = 0; index < missing.length; index += UI_BATCH_SIZE) {
    const batch = missing.slice(index, index + UI_BATCH_SIZE)
    batch.forEach((source) => inFlight.add(source))
    batches.push(batch)
  }

  try {
    for (let index = 0; index < batches.length; index += UI_CONCURRENCY) {
      const currentBatches = batches.slice(index, index + UI_CONCURRENCY)
      await Promise.all(currentBatches.map(async (batch) => {
        const { data } = await api.post('/api/translate', {
          targetLanguage: language,
          items: batch.map((source) => ({
            id: source,
            text: source,
            sourceLanguage: 'autodetect',
          })),
        })
        const translations = Object.fromEntries(
          data.translations.map(({ id, translatedText }) => [id, translatedText]),
        )
        setUiTranslations(language, translations)
      }))
    }
  } finally {
    batches.flat().forEach((source) => inFlight.delete(source))
  }
}
