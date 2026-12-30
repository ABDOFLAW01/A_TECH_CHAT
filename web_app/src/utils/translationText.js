export function splitTranslationText(text, maxBytes = 500) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error('The translation segment limit must be a positive integer.')
  }
  const characters = typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)]
      .map(({ segment }) => segment)
    : Array.from(text)
  const encoder = new TextEncoder()
  const segments = []
  let start = 0

  while (start < characters.length) {
    let end = start
    let bytes = 0
    let lastBoundary = -1
    while (end < characters.length) {
      const characterBytes = encoder.encode(characters[end]).length
      if (bytes + characterBytes > maxBytes) break
      bytes += characterBytes
      if (/[\s.!?؟،,;:]/u.test(characters[end])) lastBoundary = end + 1
      end += 1
    }
    if (end === start) throw new Error('A character exceeds the translation service segment limit.')
    if (end < characters.length && lastBoundary > start + Math.floor((end - start) * 0.6)) {
      end = lastBoundary
    }
    segments.push(characters.slice(start, end).join(''))
    start = end
  }
  return segments
}
