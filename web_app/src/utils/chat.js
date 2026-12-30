import { API_URL } from '../services/api'
import { uiText } from '../constants/i18n'

const scrollFrames = new WeakMap()

export function smoothScrollToBottom(element, duration = 700) {
  if (!element) return () => {}
  const previousFrame = scrollFrames.get(element)
  if (previousFrame) cancelAnimationFrame(previousFrame)

  const start = element.scrollTop
  const distance = Math.max(0, element.scrollHeight - element.clientHeight - start)
  if (distance < 2) return () => {}

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const animationDuration = reducedMotion ? 0 : duration
  let frame = 0
  let startedAt
  const animate = (timestamp) => {
    if (startedAt === undefined) startedAt = timestamp
    const progress = animationDuration
      ? Math.min((timestamp - startedAt) / animationDuration, 1)
      : 1
    const eased = 1 - ((1 - progress) ** 3)
    element.scrollTop = start + (distance * eased)
    if (progress < 1) {
      frame = requestAnimationFrame(animate)
      scrollFrames.set(element, frame)
    } else {
      scrollFrames.delete(element)
    }
  }
  frame = requestAnimationFrame(animate)
  scrollFrames.set(element, frame)
  return () => {
    cancelAnimationFrame(frame)
    if (scrollFrames.get(element) === frame) scrollFrames.delete(element)
  }
}

export function errorText(error) {
  return error?.response?.data?.message || error?.response?.data?.error ||
    'تعذر الاتصال بالسيرفر. تأكد أنه يعمل على المنفذ 3000.'
}

export function resolveAssetUrl(url) {
  if (!url) return ''
  if (/^(blob:|data:|https?:\/\/)/i.test(url)) return url
  return `${API_URL}${url}`
}

export function chatTitle(chat, currentUser, language = 'ar') {
  if (chat?.type === 'group') return chat.name || uiText('مجموعة', language)
  if (!chat?.peer_name || chat.peer_id == null) return uiText('بيانات الطرف الآخر غير متاحة', language)
  if (String(chat.peer_id) === String(currentUser?.id)) return uiText('محادثة غير صالحة', language)
  return chat.peer_name === currentUser?.name
    ? `${chat.peer_name} · #${chat.peer_id}`
    : chat.peer_name
}

export function chatAvatar(chat) {
  return chat?.type === 'direct' ? chat.peer_avatar : null
}

export function dedupeChats(chats) {
  const unique = new Map()
  for (const chat of chats || []) {
    if (chat?.id === undefined || chat?.id === null) continue
    const key = String(chat.id)
    unique.set(key, { ...(unique.get(key) || {}), ...chat })
  }
  return [...unique.values()].sort((left, right) =>
    String(right.last_message_time || right.created_at || '').localeCompare(
      String(left.last_message_time || left.created_at || ''),
    ),
  )
}

export function bumpConversationPreview(chats, conversationId, lastMessage, lastMessageTime) {
  const list = dedupeChats(chats)
  const index = list.findIndex((chat) => String(chat.id) === String(conversationId))
  if (index < 0) return list
  const [chat] = list.splice(index, 1)
  return [{
    ...chat,
    last_message: lastMessage,
    last_message_time: lastMessageTime,
  }, ...list]
}

export function bumpChatPreview(chats, message) {
  return bumpConversationPreview(
    chats,
    message.chat_id,
    message.text || message.file_name || 'مرفق',
    message.created_at || new Date().toISOString(),
  )
}

export function formatTime(value, language = 'ar') {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(language || 'ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds || 0)))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}
