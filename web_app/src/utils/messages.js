export function mergeMessages(current, incoming, conversationId) {
  const messagesById = new Map()
  const matchingMessages = [...(current || []), ...(incoming || [])]

  for (const message of matchingMessages) {
    if (String(message.chat_id) !== String(conversationId)) continue
    const key = String(message.id)
    if (!messagesById.has(key)) messagesById.set(key, message)
  }

  return [...messagesById.values()].sort((left, right) => {
    const idDifference = Number(left.id) - Number(right.id)
    if (Number.isFinite(idDifference) && idDifference !== 0) return idDifference
    return String(left.created_at || '').localeCompare(String(right.created_at || ''))
  })
}
