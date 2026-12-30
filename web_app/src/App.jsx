import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  ArrowUpRight, Bookmark, Forward, MessageCircle, Mic,
  Moon, Paperclip, Plus, Reply, Search, Send,
  Settings, Shield, Smile, Sun, X,
} from 'lucide-react'
import { api, connectSocket, getSessionToken, getSessionUser, setSession, socket } from './services/api'
import {
  getUiTranslationRevision,
  LANGUAGE_CODES,
  languageLabel,
  normalizeLanguageCode,
  roleLevel,
  subscribeUiTranslations,
  TABS,
  textDirection,
  uiText,
  uiTextPair,
} from './constants/i18n'
import {
  bumpChatPreview, bumpConversationPreview, chatAvatar, chatTitle,
  dedupeChats, errorText, formatTime, resolveAssetUrl, smoothScrollToBottom,
} from './utils/chat'
import { uploadFileInChunks } from './utils/uploads'
import { mergeMessages } from './utils/messages'
import Avatar from './components/common/Avatar'
import Modal from './components/common/Modal'
import AuthScreen from './components/auth/AuthScreen'
import EducationStageSetup from './components/auth/EducationStageSetup'
import WelcomePane from './components/chat/WelcomePane'
import ContextMenu from './components/chat/ContextMenu'
import ChatHeader from './components/chat/ChatHeader'
import MessageArea from './components/chat/MessageArea'
import { ChatInfoModal, MessageInfoModal } from './components/modals/ChatModals'
import ProfileModal from './components/modals/ProfileModal'
import AdminModal from './components/modals/AdminModal'
import TabSidebar from './components/tabs/TabSidebar'
import LearningHub from './components/learning/LearningHub'
import HelpChatbot from './components/common/HelpChatbot'
import CallOverlay from './components/calls/CallOverlay'
import useCallSession from './hooks/useCallSession'
import { loadUiTranslations } from './services/translation'
import './App.css'

function App() {
  const [user, setUser] = useState(() => {
    return getSessionToken() ? getSessionUser() : null
  })
  const [sessionReady, setSessionReady] = useState(() => (
    !getSessionToken() || Boolean(getSessionUser())
  ))
  const currentUserId = user?.id
  const displayUserId = user?.id ?? user?.userId ?? user?.user_id ?? '—'
  const language = normalizeLanguageCode(user?.language || localStorage.getItem('chatLanguage') || 'ar')
  const displayUserName = user?.name || user?.email || uiText('مستخدم', language)
  const translationRevision = useSyncExternalStore(
    subscribeUiTranslations,
    getUiTranslationRevision,
    getUiTranslationRevision,
  )
  const [dark, setDark] = useState(() => localStorage.getItem('chatTheme') !== 'light')
  const [fontSize, setFontSize] = useState(() => {
    const saved = Number(localStorage.getItem('chatFontSize'))
    return Number.isFinite(saved) && saved >= 14 && saved <= 20 ? saved : 16
  })
  const [tab, setTab] = useState('chats')
  const [chats, setChats] = useState([])
  const [selectedChat, setSelectedChat] = useState(null)
  const [messages, setMessages] = useState([])
  const [loadingChats, setLoadingChats] = useState(false)
  const [typing, setTyping] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null)
  const [search, setSearch] = useState('')
  const [chatSearch, setChatSearch] = useState('')
  const [chatFilter, setChatFilter] = useState('all')
  const [showNewChat, setShowNewChat] = useState(false)
  const [showGroup, setShowGroup] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showAdmin, setShowAdmin] = useState(false)
  const [lightbox, setLightbox] = useState('')
  const [reply, setReply] = useState(null)
  const [draft, setDraft] = useState('')
  const [people, setPeople] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [communityEvents, setCommunityEvents] = useState([])
  const [statuses, setStatuses] = useState([])
  const [communities, setCommunities] = useState([])
  const [calls, setCalls] = useState([])
  const [platformBanner, setPlatformBanner] = useState('')
  const [groupName, setGroupName] = useState('')
  const [selectedMembers, setSelectedMembers] = useState([])
  const [toast, setToast] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [contextMenu, setContextMenu] = useState(null)
  const [chatDetails, setChatDetails] = useState(null)
  const [messageDetails, setMessageDetails] = useState(null)
  const [messageSearch, setMessageSearch] = useState('')
  const [showMessageSearch, setShowMessageSearch] = useState(false)
  const [forwardingMessage, setForwardingMessage] = useState(null)
  const messagesEnd = useRef(null)
  const fileInput = useRef(null)
  const mediaRecorder = useRef(null)
  const recordingStream = useRef(null)
  const recordingChatId = useRef(null)
  const recordingChunks = useRef([])
  const touchStartX = useRef(null)
  const typingTimer = useRef(null)

  const notify = useCallback((message) => {
    const missingTokenMessage =
      /التوكن مطلوب|(?:auth(?:entication|orization)?\s+)?token(?:\s+is)?\s+required/i
        .test(String(message))
    if (getSessionToken() && missingTokenMessage) return
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = textDirection(language)
    loadUiTranslations(language).catch((error) => notify(language === 'ar'
      ? errorText(error)
      : 'Some interface text could not be translated; showing the English fallback.'))
  }, [language, notify, translationRevision])

  const refreshCommunityContent = useCallback(async () => {
    try {
      const [announcementResponse, eventResponse] = await Promise.all([
        api.get('/api/announcements'),
        api.get('/api/community/events'),
      ])
      setAnnouncements(announcementResponse.data.announcements || [])
      setCommunityEvents(eventResponse.data.events || [])
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }, [language, notify])

  const refreshStatuses = useCallback(async () => {
    try {
      const { data } = await api.get('/api/statuses')
      setStatuses(data.statuses || [])
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }, [language, notify])

  const refreshCommunities = useCallback(async () => {
    try {
      const { data } = await api.get('/api/communities')
      setCommunities(data.communities || [])
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }, [language, notify])

  const refreshCalls = useCallback(async () => {
    try {
      const { data } = await api.get('/api/calls')
      setCalls(data.calls || [])
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }, [language, notify])

  const {
    activeCall,
    incomingCall,
    localStream,
    remoteStream,
    muted,
    cameraEnabled,
    elapsedSeconds,
    startCall,
    acceptCall,
    rejectCall,
    finishCall,
    toggleMute,
    toggleCamera,
  } = useCallSession({ user, chats, language, notify, refreshCalls })

  const refreshChats = useCallback(async () => {
    if (!getSessionToken()) return
    try {
      const { data } = await api.get('/api/chats')
      setChats(dedupeChats(data.chats))
    } catch (error) {
      notify(uiText(errorText(error), language))
    } finally {
      setLoadingChats(false)
    }
  }, [language, notify])

  useEffect(() => {
    let active = true
    const token = getSessionToken()
    if (!token) {
      setSession('', null)
      return () => { active = false }
    }
    connectSocket(token)
    api.get('/api/users/me')
      .then(({ data }) => {
        if (!active) return
        if (!data?.user || data.user.id == null) {
          throw new Error('Current-session endpoint returned no user identity')
        }
        setSession(token, data.user)
        setUser(data.user)
        setDark(data.user.theme === 'dark')
      }).catch((error) => {
        if (!active) return
        if (error.response?.status === 401 &&
            error.response?.data?.error === 'التوكن غير صالح أو منتهي') {
          setSession('', null)
          setUser(null)
        } else {
          console.warn('[session] Could not refresh /api/users/me; keeping the stored session', {
            status: error.response?.status,
            reason: error.response?.data?.error || error.message,
          })
        }
      }).finally(() => {
        if (active) setSessionReady(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const activeSocket = socket
    if (!user || !activeSocket) return undefined
    const onConversationUpdated = (summary) => {
      const conversationId = summary?.conversation_id ?? summary?.conversationId
      if (conversationId === undefined) return
      const activeConversation = String(selectedChat?.id) === String(conversationId)
      setChats((current) => {
        if (!current.some((chat) => String(chat.id) === String(conversationId))) {
          refreshChats()
          return current
        }
        const updated = bumpConversationPreview(
          current,
          conversationId,
          summary.last_message || 'مرفق',
          summary.last_message_time || new Date().toISOString(),
        )
        return updated.map((chat) => {
          if (String(chat.id) !== String(conversationId)) return chat
          const currentUnread = Number(chat.unread_count ?? chat.unreadCount ?? 0)
          const reportedUnread = Number(summary.unread_count)
          const unreadCount = activeConversation ? 0
            : Number.isSafeInteger(reportedUnread) ? reportedUnread : currentUnread + 1
          return { ...chat, unread_count: unreadCount, unreadCount }
        })
      })
    }
    const onChatUnreadCount = ({ chatId, unreadCount }) => {
      setChats((current) => current.map((chat) => String(chat.id) === String(chatId)
        ? { ...chat, unread_count: unreadCount, unreadCount }
        : chat))
    }
    const onOnlineStatus = ({ userId, isOnline, lastSeen }) => {
      setChats((current) => current.map((chat) =>
        chat.type === 'direct' && String(chat.peer_id) === String(userId)
          ? { ...chat, peer_is_online: isOnline ? 1 : 0, peer_last_seen: lastSeen || chat.peer_last_seen }
          : chat,
      ))
      setSelectedChat((current) =>
        current && current.type === 'direct' && String(current.peer_id) === String(userId)
          ? { ...current, peer_is_online: isOnline ? 1 : 0, peer_last_seen: lastSeen || current.peer_last_seen }
          : current,
      )
    }
    activeSocket.on('conversation_updated', onConversationUpdated)
    activeSocket.on('chat_unread_count', onChatUnreadCount)
    activeSocket.on('online_status', onOnlineStatus)
    return () => {
      activeSocket.off('conversation_updated', onConversationUpdated)
      activeSocket.off('chat_unread_count', onChatUnreadCount)
      activeSocket.off('online_status', onOnlineStatus)
    }
  }, [user, selectedChat, refreshChats, language])

  useEffect(() => {
    if (!user) return undefined
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshChats()
    }
    window.addEventListener('focus', refreshChats)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.removeEventListener('focus', refreshChats)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [user, refreshChats, language])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    api.get('/api/chats')
      .then(({ data }) => { if (active) setChats(dedupeChats(data.chats)) })
      .catch((error) => { if (active) notify(uiText(errorText(error), language)) })
      .finally(() => { if (active) setLoadingChats(false) })
    return () => { active = false }
  }, [user, notify, language])

  useEffect(() => {
    if (!currentUserId) return undefined
    let active = true
    Promise.all([
      api.get('/api/announcements'),
      api.get('/api/community/events'),
      api.get('/api/statuses'),
      api.get('/api/communities'),
      api.get('/api/calls'),
      api.get('/api/platform/settings'),
    ])
      .then(([annRes, evtRes, statusRes, commRes, callRes, settingsRes]) => {
        if (!active) return
        setAnnouncements(annRes.data.announcements || [])
        setCommunityEvents(evtRes.data.events || [])
        setStatuses(statusRes.data.statuses || [])
        setCommunities(commRes.data.communities || [])
        setCalls(callRes.data.calls || [])
        setPlatformBanner(settingsRes.data.settings?.announcement_banner || '')
      })
      .catch((error) => { if (active) notify(uiText(errorText(error), language)) })
    return () => { active = false }
  }, [currentUserId, notify, language])

  useEffect(() => {
    if (!selectedChat) return undefined
    let active = true
    const chatId = selectedChat.id
    const activeSocket = socket
    const loadMessages = async () => {
      let data
      try {
        ({ data } = await api.get(`/api/chats/${chatId}/messages`))
      } catch (error) {
        if (active) notify(uiText(errorText(error), language))
        return
      }
      if (!active) return
      setMessages((current) => mergeMessages(current, data.messages, chatId))
      try {
        const { data: seen } = await api.post(`/api/chats/${chatId}/seen`)
        if (!active) return
        const seenIds = new Set((seen.messageIds || []).map(String))
        if (seenIds.size) {
          setMessages((current) => current.map((message) => seenIds.has(String(message.id))
            ? { ...message, status: 'seen' }
            : message))
        }
        setChats((current) => current.map((chat) => String(chat.id) === String(chatId)
          ? { ...chat, unread_count: 0, unreadCount: 0 }
          : chat))
      } catch (error) {
        if (active) notify(uiText(errorText(error), language))
      }
    }
    const joinConversation = () => {
      activeSocket?.emit('join_conversation', chatId, (result) => {
        if (active && result?.joined) loadMessages()
      })
    }
    loadMessages()
    activeSocket?.on('connect', joinConversation)

    const receive = (message) => {
      if (Number(message.chat_id) !== Number(chatId)) return
      setMessages((current) => mergeMessages(current, [message], chatId))
      setChats((current) => bumpChatPreview(current, message))
      if (String(message.sender_id) !== String(currentUserId)) {
        activeSocket?.emit('message_delivered', { messageId: message.id })
        activeSocket?.emit('message_seen', { chatId, messageId: message.id })
      }
    }
    const onTyping = (event) => {
      if (Number(event.chatId) === Number(chatId)) setTyping(Boolean(event.isTyping))
    }
    const onDelivered = ({ messageId }) => {
      setMessages((current) => current.map((item) => String(item.id) === String(messageId) ? { ...item, status: 'delivered' } : item))
    }
    const onSeen = ({ messageId }) => {
      setMessages((current) => current.map((item) => String(item.id) === String(messageId) ? { ...item, status: 'seen' } : item))
    }
    const onRemoved = ({ messageId }) => {
      setMessages((current) => current.map((item) => String(item.id) === String(messageId) ? {
        ...item, is_deleted: 1, text: 'تم حذف هذه الرسالة', file_url: null, file_name: null, file_type: null,
      } : item))
    }
    const onReaction = ({ messageId, userId, emoji, active: isActive }) => {
      setMessages((current) => current.map((item) => {
        if (Number(item.id) !== Number(messageId)) return item
        const reactions = (item.reactions || []).filter((reaction) => Number(reaction.userId ?? reaction.user_id) !== Number(userId))
        if (isActive) reactions.push({ userId, emoji })
        return { ...item, reactions }
      }))
    }
    const onFlag = ({ messageId, userId, flag, active: isActive }) => {
      if (Number(userId) !== Number(currentUserId)) return
      setMessages((current) => current.map((item) => Number(item.id) === Number(messageId)
        ? { ...item, [flag === 'pin' ? 'pinned' : 'starred']: isActive }
        : item))
    }
    activeSocket?.on('new_message', receive)
    activeSocket?.on('typing', onTyping)
    activeSocket?.on('message_delivered', onDelivered)
    activeSocket?.on('message_seen', onSeen)
    activeSocket?.on('message_removed', onRemoved)
    activeSocket?.on('message_reaction', onReaction)
    activeSocket?.on('message_flag', onFlag)
    if (activeSocket?.connected) joinConversation()
    return () => {
      active = false
      activeSocket?.off('connect', joinConversation)
      activeSocket?.off('new_message', receive)
      activeSocket?.off('typing', onTyping)
      activeSocket?.off('message_delivered', onDelivered)
      activeSocket?.off('message_seen', onSeen)
      activeSocket?.off('message_removed', onRemoved)
      activeSocket?.off('message_reaction', onReaction)
      activeSocket?.off('message_flag', onFlag)
      activeSocket?.emit('typing', { chatId, isTyping: false })
    }
  }, [selectedChat, currentUserId, language, notify])

  useEffect(() => {
    if (mediaRecorder.current && recordingChatId.current &&
        Number(recordingChatId.current) !== Number(selectedChat?.id)) {
      mediaRecorder.current.stop()
      setIsRecording(false)
    }
  }, [selectedChat?.id])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      smoothScrollToBottom(messagesEnd.current?.parentElement)
    })
    return () => cancelAnimationFrame(frame)
  }, [messages, selectedChat?.id])

  useEffect(() => {
    if (!contextMenu) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setContextMenu(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [contextMenu])

  async function searchPeople(value) {
    setSearch(value)
    if (!value.trim()) { setPeople([]); return }
    try {
      const { data } = await api.get('/api/users', { params: { search: value } })
      setPeople(data.users || [])
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function startDirectChat(person) {
    try {
      const { data } = await api.post('/api/chats/direct', { userId: person.id })
      setShowNewChat(false)
      setSearch('')
      setTab('chats')
      setSelectedChat({
        ...data.chat,
        peer_id: person.id,
        peer_name: person.name,
        peer_avatar: person.avatarUrl,
        peer_is_online: person.isOnline,
        peer_last_seen: person.lastSeen,
      })
      await refreshChats()
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function createGroup(event) {
    event.preventDefault()
    try {
      const { data } = await api.post('/api/chats/group', {
        name: groupName,
        memberIds: selectedMembers,
      })
      setShowGroup(false)
      setGroupName('')
      setSelectedMembers([])
      setTab('chats')
      setSelectedChat({ ...data.chat, type: 'group' })
      await refreshChats()
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function sendText(event) {
    event?.preventDefault()
    if (!selectedChat || !draft.trim()) return
    const text = draft.trim()
    setDraft('')
    socket?.emit('typing', { chatId: selectedChat.id, isTyping: false })
    try {
      const { data } = await api.post(`/api/chats/${selectedChat.id}/messages`, {
        text,
        replyTo: reply?.id || null,
      })
      setReply(null)
      setMessages((current) => mergeMessages(current, [data.message], selectedChat.id))
      refreshChats()
    } catch (error) {
      setDraft(text)
      notify(uiText(errorText(error), language))
    }
  }

  function onDraft(value) {
    setDraft(value)
    if (!selectedChat) return
    socket?.emit('typing', { chatId: selectedChat.id, isTyping: Boolean(value.trim()) })
    window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      socket?.emit('typing', { chatId: selectedChat.id, isTyping: false })
    }, 1400)
  }

  async function uploadFile(file, text = '', chatId = selectedChat?.id) {
    if (!chatId || !file) return
    let uploadId = ''
    try {
      setUploadProgress(0)
      uploadId = await uploadFileInChunks(file, {
        purpose: 'chat',
        chatId,
        onUploadId: (id) => { uploadId = id },
        onProgress: setUploadProgress,
      })
      const { data } = await api.post(`/api/chats/${chatId}/attachments`, {
        attachmentId: uploadId,
        text,
        replyTo: reply?.id,
      })
      if (Number(selectedChat?.id) === Number(chatId)) {
        setMessages((current) => mergeMessages(current, [data.message], chatId))
      }
      setReply(null)
      refreshChats()
    } catch (error) {
      if (uploadId) await api.post(`/api/uploads/${uploadId}/abort`).catch(() => {})
      notify(uiText(errorText(error), language))
    } finally {
      setUploadProgress(null)
    }
  }

  async function reportMessage(message) {
    const reason = window.prompt('اكتب سبب الإبلاغ عن هذه الرسالة:')
    if (!reason?.trim()) return
    try {
      await api.post('/api/reports', {
        targetUserId: message.sender_id,
        chatId: message.chat_id,
        messageId: message.id,
        reason: reason.trim(),
      })
      notify('تم إرسال البلاغ للإدارة')
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  function showContextMenu(event, type, target = null) {
    event.preventDefault()
    const width = 270
    const height = type === 'message' ? 390 : 340
    setContextMenu({
      type,
      target,
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - height - 8)),
    })
  }

  async function reactToMessage(message, emoji) {
    try {
      const { data } = await api.post(`/api/messages/${message.id}/reactions`, { emoji })
      const reactions = data.reactions.map((reaction) => ({
        userId: reaction.user_id ?? reaction.userId,
        emoji: reaction.emoji,
      }))
      setMessages((current) => current.map((item) => Number(item.id) === Number(message.id)
        ? { ...item, reactions }
        : item))
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function toggleMessageFlag(message, flag) {
    try {
      const { data } = await api.post(`/api/messages/${message.id}/flags`, { flag })
      setMessages((current) => current.map((item) => Number(item.id) === Number(message.id)
        ? { ...item, [flag === 'pin' ? 'pinned' : 'starred']: data.active }
        : item))
      notify(data.active ? (flag === 'pin' ? 'تم تثبيت الرسالة' : 'تم تمييز الرسالة بنجمة') : 'تمت إزالة التمييز')
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function showChatInfo(chat) {
    try {
      const { data } = await api.get(`/api/chats/${chat.id}/info`)
      setChatDetails(data)
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function toggleFavorite(chat) {
    try {
      const { data } = await api.post(`/api/chats/${chat.id}/favorite`)
      setSelectedChat((current) => current?.id === chat.id ? { ...current, is_favorite: data.favorite ? 1 : 0 } : current)
      await refreshChats()
      notify(data.favorite ? 'أضيفت إلى المفضلة' : 'أزيلت من المفضلة')
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function changeChatTheme(chat) {
    const themes = ['dark', 'teal', 'charcoal']
    const theme = themes[(themes.indexOf(chat.chat_theme || 'dark') + 1) % themes.length]
    try {
      await api.post(`/api/chats/${chat.id}/theme`, { theme })
      setSelectedChat((current) => current?.id === chat.id ? { ...current, chat_theme: theme } : current)
      await refreshChats()
      notify('تم تحديث سمة المحادثة')
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function clearChat(chat) {
    if (!window.confirm('سيتم إخفاء الرسائل من قائمتك فقط، دون حذفها لدى بقية المشاركين. متابعة؟')) return
    try {
      await api.delete(`/api/chats/${chat.id}/messages`)
      setMessages([])
      await refreshChats()
      notify('تم مسح المحادثة من قائمتك')
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function leaveChat(chat) {
    if (!window.confirm('إزالة هذه المحادثة من قائمتك؟ لن تُحذف رسائل بقية المشاركين.')) return
    try {
      await api.delete(`/api/chats/${chat.id}`)
      setSelectedChat(null)
      setMessages([])
      setReply(null)
      await refreshChats()
      notify('تمت إزالة المحادثة من قائمتك')
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function forwardMessage(message, chatId) {
    try {
      await api.post(`/api/messages/${message.id}/forward`, { chatId })
      setForwardingMessage(null)
      notify('تمت إعادة توجيه الرسالة')
      if (Number(selectedChat?.id) === Number(chatId)) {
        const { data } = await api.get(`/api/chats/${chatId}/messages`)
        setMessages(data.messages || [])
      }
      await refreshChats()
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  function exportChat(chat) {
    const content = messages.map((message) =>
      `[${message.created_at}] ${message.sender_name}: ${message.is_deleted ? '[تم حذف الرسالة]' : message.text || message.file_name || '[مرفق]'}`,
    ).join('\n')
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `chat-${chat.id}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.text || '')
      notify('تم نسخ الرسالة')
    } catch {
      notify('تعذر نسخ الرسالة من هذا المتصفح')
    }
  }

  async function deleteOwnMessage(message) {
    if (!window.confirm(uiText('حذف هذه الرسالة لدى جميع المشاركين؟', language))) return
    try {
      await api.delete(`/api/messages/${message.id}`)
      setMessages((current) => current.map((item) => String(item.id) === String(message.id) ? {
        ...item, is_deleted: 1, text: 'تم حذف هذه الرسالة', file_url: null, file_name: null, file_type: null,
      } : item))
      await refreshChats()
      notify(uiText('تم حذف الرسالة من المحادثة', language))
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  async function toggleRecording() {
    if (isRecording && mediaRecorder.current) {
      mediaRecorder.current.stop()
      setIsRecording(false)
      socket?.emit('recording_audio', { chatId: selectedChat?.id, isRecording: false })
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      notify('تسجيل الصوت غير مدعوم في هذا المتصفح')
      return
    }
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chatId = selectedChat.id
      const candidates = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
      const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
        ? candidates.find((type) => MediaRecorder.isTypeSupported(type))
        : undefined
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      mediaRecorder.current = recorder
      recordingStream.current = stream
      recordingChatId.current = chatId
      recordingChunks.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingChunks.current.push(event.data)
      }
      recorder.onstop = async () => {
        try {
          const blob = new Blob(recordingChunks.current, { type: recorder.mimeType || 'audio/webm' })
          if (!blob.size) { notify('لم يتم تسجيل صوت؛ حاول مرة أخرى'); return }
          const extension = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm'
          await uploadFile(new File([blob], `voice-${Date.now()}.${extension}`, { type: blob.type }), '', chatId)
        } finally {
          stream.getTracks().forEach((track) => track.stop())
          recordingStream.current = null
          mediaRecorder.current = null
          recordingChatId.current = null
          recordingChunks.current = []
        }
      }
      recorder.start()
      setIsRecording(true)
      socket?.emit('recording_audio', { chatId: selectedChat?.id, isRecording: true })
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop())
      notify(error.name === 'NotAllowedError'
        ? 'اسمح باستخدام الميكروفون لتسجيل رسالة صوتية'
        : 'تعذر بدء التسجيل الصوتي؛ تحقق من الميكروفون والمتصفح')
    }
  }

  async function logout() {
    const recorder = mediaRecorder.current
    if (recorder) {
      recorder.onstop = null
      recorder.onerror = null
      if (recorder.state !== 'inactive') recorder.stop()
    }
    recordingStream.current?.getTracks().forEach((track) => track.stop())
    recordingStream.current = null
    mediaRecorder.current = null
    recordingChatId.current = null
    recordingChunks.current = []
    setIsRecording(false)
    if (activeCall || incomingCall) {
      const status = incomingCall
        ? 'declined'
        : activeCall.direction === 'outgoing' && activeCall.phase === 'ringing'
          ? 'cancelled'
          : 'ended'
      await finishCall(status)
    }
    setSession('', null)
    setUser(null)
    setSelectedChat(null)
  }

  function activateTheme() {
    const theme = dark ? 'light' : 'dark'
    setDark(theme === 'dark')
    localStorage.setItem('chatTheme', theme)
    api.patch('/api/users/me', { theme })
      .then(({ data }) => {
        setSession(getSessionToken(), data.user)
        setUser(data.user)
      })
      .catch((error) => notify(uiText(errorText(error), language)))
  }

  async function changeLanguage(nextLanguage) {
    const selectedLanguage = normalizeLanguageCode(nextLanguage)
    try {
      const { data } = await api.patch('/api/users/me', { language: selectedLanguage })
      setSession(getSessionToken(), data.user)
      setUser(data.user)
      localStorage.setItem('chatLanguage', selectedLanguage)
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }

  function onAuthenticated(authenticatedUser) {
    const selectedLanguage = normalizeLanguageCode(
      localStorage.getItem('chatLanguage') || authenticatedUser.language || 'ar',
    )
    const userWithLanguage = { ...authenticatedUser, language: selectedLanguage }
    setSession(getSessionToken(), userWithLanguage)
    setUser(userWithLanguage)
    const authenticatedDark = authenticatedUser.theme === 'dark'
    setDark(authenticatedDark)
    localStorage.setItem('chatTheme', authenticatedDark ? 'dark' : 'light')
    localStorage.setItem('chatLanguage', selectedLanguage)
    if (authenticatedUser.language !== selectedLanguage) {
      api.patch('/api/users/me', { language: selectedLanguage })
        .then(({ data }) => {
          setSession(getSessionToken(), data.user)
          setUser(data.user)
        })
        .catch((error) => notify(uiText(errorText(error), language)))
    }
  }

  if (!sessionReady) {
    return (
      <main className={`auth-page ${dark ? 'dark' : 'light'}`} dir={textDirection(language)}>
        <div className="auth-card" role="status">
          {uiText('جارٍ استعادة جلستك…', language)}
        </div>
      </main>
    )
  }

  if (!user) {
    return <AuthScreen onAuthenticated={onAuthenticated} />
  }

  const activeTab = TABS.find((item) => item.id === tab)
  const activeChat = chats.find((chat) => String(chat.id) === String(selectedChat?.id))
  const activeConversation = activeChat ? { ...selectedChat, ...activeChat } : selectedChat
  const activeTitle = activeConversation
    ? chatTitle(activeConversation, user, language)
    : uiText('محادثة جديدة', language)
  const visibleChats = chats.filter((chat) => {
    const name = chatTitle(chat, user, language)
    const matchesSearch = `${name} ${chat.last_message || ''}`.toLowerCase().includes(chatSearch.toLowerCase())
    const matchesFilter = chatFilter === 'all' ||
      (chatFilter === 'unread' && Number(chat.unread_count) > 0) ||
      (chatFilter === 'favorite' && Boolean(chat.is_favorite)) ||
      (chatFilter === 'groups' && chat.type === 'group')
    return matchesSearch && matchesFilter
  })
  const visibleMessages = messages.filter((message) =>
    !messageSearch || `${message.text || ''} ${message.file_name || ''}`.toLowerCase().includes(messageSearch.toLowerCase()),
  )

  if (user?.accountType === 'student' && roleLevel(user.role) < 3 && !user.educationStage) {
    return <EducationStageSetup language={language} onComplete={setUser} />
  }

  return (
    <div className={`app-shell ${dark ? 'dark' : ''}`} dir={textDirection(language)} style={{ '--user-accent': user.accentColor || '#7791f4', '--app-zoom': fontSize / 16 }}>
      <header className="top-header">
        <div className="header-brand">
          <img src="/a_tech_chat_logo.png" alt="" />
          <strong>A_TECH_CHAT</strong>
        </div>
        <div className="header-profile">
          <Avatar name={displayUserName} avatarUrl={user.avatarUrl || user.photoUrl || user.photo_url || user.avatar_url} small online onPreview={setLightbox} />
          <button type="button" className="header-profile-copy" onClick={() => setShowSettings(true)} title={uiText('الملف الشخصي', language)}>
            <strong>{displayUserName}</strong>
            <small>{uiText(user.roleLabel || 'عضو', language)} · ID {displayUserId}</small>
          </button>
        </div>
        <div className="header-actions">
          <label className="language-toggle" title={uiText('تغيير اللغة', language)}>
            <span className="sr-only">{uiText('تغيير اللغة', language)}</span>
            <select aria-label={uiText('تغيير اللغة', language)} value={language} onChange={(event) => changeLanguage(event.target.value)}>
              {(LANGUAGE_CODES.includes(language) ? LANGUAGE_CODES : [...LANGUAGE_CODES, language])
                .map((code) => <option key={code} value={code}>{languageLabel(code)}</option>)}
            </select>
          </label>
          <button type="button" className="icon-button" title={uiText(dark ? 'الوضع الفاتح' : 'الوضع الداكن', language)} onClick={activateTheme}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button type="button" className="icon-button" title={uiText('محادثة جديدة', language)} onClick={() => setShowNewChat(true)}>
            <Search />
          </button>
        </div>
      </header>

      {platformBanner && <div className="platform-banner">{platformBanner}</div>}
      <main className={`messenger ${selectedChat ? 'chat-open' : ''} ${['library', 'teachers', 'teacher-space', 'tutor'].includes(tab) ? 'learning-open' : ''}`}>
        <nav className="navigation-rail" aria-label={uiText('التنقل الرئيسي', language)}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`rail-button ${tab === id ? 'selected' : ''}`}
              title={uiText(label, language)}
              aria-label={uiText(label, language)}
              onClick={() => { setTab(id); setSelectedChat(null) }}
            >
              <Icon size={21} />
            </button>
          ))}
          <div className="rail-spacer" />
          {roleLevel(user.role) >= 2 && (
            <button type="button" className="rail-button admin-trigger" title={uiText('لوحة الإدارة', language)} onClick={() => setShowAdmin(true)}>
              <Shield size={20} />
            </button>
          )}
          <button type="button" className="rail-button" title={uiText('الإعدادات', language)} onClick={() => setShowSettings(true)}>
            <Settings size={20} />
          </button>
          <button type="button" className="rail-profile" title={`${displayUserName} · ID ${displayUserId}`} onClick={() => setShowSettings(true)}>
            <Avatar name={displayUserName} avatarUrl={user.avatarUrl || user.photoUrl || user.photo_url || user.avatar_url} onPreview={setLightbox} />
          </button>
          <button type="button" className="rail-logout" title={uiText('تسجيل الخروج', language)} onClick={logout}>
            <ArrowUpRight size={17} />
          </button>
        </nav>

        <aside className="sidebar">
          <div className="sidebar-title">
            <h1>{tab === 'chats' ? uiText('الدردشات', language) : uiText(activeTab?.label, language)}</h1>
            <div className="sidebar-tools">
              <button type="button" className="icon-button" title={uiText('محادثة جديدة', language)} onClick={() => setShowNewChat(true)}><MessageCircle /></button>
              <button type="button" className="icon-button" title={uiText('مجموعة جديدة', language)} onClick={() => setShowGroup(true)}><Plus /></button>
            </div>
          </div>

          {tab === 'chats' ? (
            <>
              <div className="search-box">
                <Search size={17} />
                <input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder={uiText('ابحث في الدردشات', language)} />
                {chatSearch && <button type="button" onClick={() => setChatSearch('')}><X size={15} /></button>}
              </div>
              <div className="filter-chips">
                {[['all', 'الكل'], ['unread', 'غير مقروءة'], ['favorite', 'المفضلة'], ['groups', 'المجموعات']].map(([value, label]) => (
                  <button type="button" key={value} className={chatFilter === value ? 'selected' : ''} onClick={() => setChatFilter(value)}>
                    {uiText(label, language)}
                  </button>
                ))}
              </div>
              <div className="chat-list">
                {loadingChats ? <div className="empty-sidebar">{uiText('جارٍ تحميل المحادثات…', language)}</div> : visibleChats.map((chat) => (
                  <button
                    type="button"
                    className={`chat-row ${selectedChat?.id === chat.id ? 'active' : ''}`}
                    key={chat.id}
                    onContextMenu={(event) => showContextMenu(event, 'chat', chat)}
                    onClick={() => { setMessages([]); setSelectedChat(chat); setReply(null); setMessageSearch('') }}
                  >
                    <Avatar name={chatTitle(chat, user, language)} avatarUrl={chatAvatar(chat)} group={chat.type === 'group'} onPreview={setLightbox} />
                    <div className="chat-row-copy">
                      <div className="row-title">
                        <strong>{chatTitle(chat, user, language)}</strong>
                        <time>{formatTime(chat.last_message_time, language)}</time>
                      </div>
                      <div className="row-last">
                        <span>{chat.last_message || uiText('ابدأ المحادثة', language)}</span>
                        {Number(chat.unread_count) > 0 && <b className="unread-badge">{chat.unread_count}</b>}
                        {chat.is_favorite ? <Bookmark size={13} className="favorite-mark" /> : null}
                      </div>
                    </div>
                  </button>
                ))}
                {visibleChats.length === 0 && !loadingChats && (
                  <div className="empty-sidebar">
                    <MessageCircle size={28} />
                    <span>{chats.length ? uiText('لا توجد محادثات مطابقة', language) : uiText('محادثة جديدة', language)}</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <TabSidebar
              tab={tab}
              user={user}
              chats={chats}
              announcements={announcements}
              events={communityEvents}
              statuses={statuses}
              communities={communities}
              calls={calls}
              language={language}
              onSelectTab={setTab}
              onOpenChat={(chat) => { setTab('chats'); setSelectedChat({ ...chat, type: 'group' }); refreshChats() }}
              onStartCall={startCall}
              onRefreshStatuses={refreshStatuses}
              onRefreshCommunities={refreshCommunities}
              onNotify={notify}
            />
          )}

          <div className="sidebar-footer">
            <span className="online-dot" /> {uiText('حالَتك: متصل', language)}
            <span className="sidebar-user-name">{user.name}</span>
          </div>
        </aside>

        <section className={`conversation theme-${selectedChat?.chat_theme || 'dark'}`}>
          {selectedChat ? (
            <>
              <ChatHeader
                chat={activeConversation}
                title={activeTitle}
                avatarUrl={chatAvatar(activeConversation)}
                typing={typing}
                language={language}
                onBack={() => setSelectedChat(null)}
                onPreview={setLightbox}
                onVideoCall={() => startCall(activeConversation, 'video')}
                onVoiceCall={() => startCall(activeConversation, 'audio')}
                onSearch={() => setShowMessageSearch((value) => !value)}
                onMore={(event) => showContextMenu(event, 'chat', selectedChat)}
              />

              {showMessageSearch && (
                <div className="search-box conversation-search">
                  <Search size={16} />
                  <input autoFocus value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} placeholder={uiText('ابحث في المحادثة', language)} />
                  <button type="button" onClick={() => { setMessageSearch(''); setShowMessageSearch(false) }}><X size={15} /></button>
                </div>
              )}

              <MessageArea
                messages={visibleMessages}
                allMessages={messages}
                chat={activeConversation}
                currentUserId={currentUserId}
                language={language}
                messagesEndRef={messagesEnd}
                onContextMenuMessage={(event, message) => showContextMenu(event, 'message', message)}
                onContextMenuBackground={(event) => showContextMenu(event, 'background', selectedChat)}
                onReply={setReply}
                onReport={reportMessage}
                onReact={reactToMessage}
                onPreview={setLightbox}
                onTouchStart={(event) => { touchStartX.current = event.touches[0].clientX }}
                onTouchEnd={(event, message) => {
                  if (touchStartX.current !== null && Math.abs(event.changedTouches[0].clientX - touchStartX.current) > 65) setReply(message)
                  touchStartX.current = null
                }}
              />

              {uploadProgress !== null && (
                <div className="chat-upload-progress" role="status">
                  <span>{uiTextPair('جارٍ رفع المرفق', 'Uploading attachment', language)} · {uploadProgress}%</span>
                  <progress max="100" value={uploadProgress} aria-label={uiText('تقدم رفع الملف', language)} />
                </div>
              )}

              {reply && (
                <div className="reply-bar">
                  <div><Reply size={17} /><span><b>{uiTextPair('الرد على', 'Replying to', language)}</b><small>{reply.text || reply.file_name || uiText('ملف', language)}</small></span></div>
                  <button type="button" className="icon-button" onClick={() => setReply(null)}><X size={18} /></button>
                </div>
              )}

              <form className="composer" onSubmit={sendText}>
                <button type="button" className="icon-button" title={uiText('إيموجي', language)} onClick={() => setDraft((value) => `${value}😊`)}><Smile /></button>
                <input ref={fileInput} type="file" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt" onChange={(event) => { uploadFile(event.target.files?.[0]); event.target.value = '' }} />
                <button type="button" className="icon-button" title={uiText('مرفقات', language)} onClick={() => fileInput.current?.click()}><Paperclip /></button>
                <input className="message-input" value={draft} onChange={(event) => onDraft(event.target.value)} placeholder={uiText('اكتب رسالة', language)} maxLength={4000} />
                {draft.trim() ? (
                  <button className="send-button" type="submit" title={uiText('إرسال', language)}><Send size={19} /></button>
                ) : (
                  <button className={`send-button ${isRecording ? 'recording' : ''}`} type="button" title={uiText(isRecording ? 'إيقاف التسجيل' : 'رسالة صوتية', language)} onClick={toggleRecording}><Mic size={19} /></button>
                )}
              </form>

              {isRecording && (
                <div className="recording-strip">
                  <span className="recording-pulse" /> {uiText('جارٍ تسجيل مقطع صوتي', language)}
                  <div className="waveform">{Array.from({ length: 22 }, (_, index) => <i key={index} style={{ height: `${8 + ((index * 17) % 20)}px` }} />)}</div>
                  <button type="button" onClick={toggleRecording}><Send size={16} /></button>
                </div>
              )}
            </>
          ) : ['library', 'teachers', 'teacher-space', 'tutor'].includes(tab) ? (
            <LearningHub
              tab={tab}
              user={user}
              language={language}
              notify={notify}
              onAskTeacher={startDirectChat}
              onOpenRoom={() => {
                setSelectedChat(null)
                setTab('teacher-space')
                refreshCommunities()
              }}
            />
          ) : (
            <WelcomePane onNewChat={() => setShowNewChat(true)} language={language} />
          )}
        </section>
      </main>

      {!(tab === 'chats' && selectedChat) && <HelpChatbot language={language} />}

      <ContextMenu
        contextMenu={contextMenu}
        currentUserId={currentUserId}
        language={language}
        onClose={() => setContextMenu(null)}
        onReact={reactToMessage}
        onMessageDetails={setMessageDetails}
        onReply={setReply}
        onCopy={copyMessage}
        onForward={setForwardingMessage}
        onToggleFlag={toggleMessageFlag}
        onDeleteOwnMessage={deleteOwnMessage}
        onCloseChat={() => { setSelectedChat(null); setMessages([]) }}
        onShowChatInfo={showChatInfo}
        onShowMessageSearch={() => setShowMessageSearch(true)}
        onChangeChatTheme={changeChatTheme}
        onToggleFavorite={toggleFavorite}
        onExportChat={exportChat}
        onClearChat={clearChat}
        onLeaveChat={leaveChat}
      />

      {chatDetails && <ChatInfoModal details={chatDetails} userId={user.id} language={language} onClose={() => setChatDetails(null)} onPreview={setLightbox} />}
      {messageDetails && <MessageInfoModal message={messageDetails} language={language} onClose={() => setMessageDetails(null)} />}

      {forwardingMessage && (
        <Modal title={uiText('إعادة توجيه', language)} dir={textDirection(language)} onClose={() => setForwardingMessage(null)}>
          <div className="modal-list">
            {chats.filter((chat) => Number(chat.id) !== Number(selectedChat?.id)).map((chat) => (
              <button type="button" className="chat-row" key={chat.id} onClick={() => forwardMessage(forwardingMessage, chat.id)}>
                <Avatar name={chatTitle(chat, user)} avatarUrl={chatAvatar(chat)} group={chat.type === 'group'} />
                <div className="chat-row-copy">
                  <strong>{chatTitle(chat, user, language)}</strong>
                  <span>{uiTextPair('إرسال الرسالة إلى هذه الدردشة', 'Forward to this chat', language)}</span>
                </div>
                <Forward size={17} />
              </button>
            ))}
            {chats.length <= 1 && <p className="modal-hint">{uiText('لا توجد محادثة أخرى لإرسال الرسالة إليها.', language)}</p>}
          </div>
        </Modal>
      )}

      {showNewChat && (
        <Modal title={uiText('محادثة جديدة', language)} dir={textDirection(language)} onClose={() => { setShowNewChat(false); setPeople([]); setSearch('') }}>
          <div className="search-box modal-search">
            <Search size={17} />
            <input autoFocus value={search} onChange={(event) => searchPeople(event.target.value)} placeholder={uiText('ابحث بالاسم أو البريد', language)} />
          </div>
          <div className="modal-list">
            {people.map((person) => (
              <button type="button" className="chat-row" key={person.id} onClick={() => startDirectChat(person)}>
                <Avatar name={person.name} avatarUrl={person.avatarUrl} onPreview={setLightbox} />
                <div className="chat-row-copy"><strong>{person.name}</strong><span>{person.email}</span></div>
                <ArrowUpRight size={17} />
              </button>
            ))}
            {people.length === 0 && <p className="modal-hint">{uiText('اكتب اسمًا أو بريدًا للبحث بين المستخدمين.', language)}</p>}
          </div>
        </Modal>
      )}

      {showGroup && (
        <Modal title={uiText('إنشاء مجموعة', language)} dir={textDirection(language)} onClose={() => setShowGroup(false)}>
          <form className="group-form" onSubmit={createGroup}>
            <label>
              {uiText('اسم المجموعة', language)}
              <input required minLength={2} maxLength={80} value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={uiText('مثال: العائلة', language)} />
            </label>
            <div className="search-box modal-search">
              <Search size={17} />
              <input value={search} onChange={(event) => searchPeople(event.target.value)} placeholder={uiText('ابحث عن أعضاء', language)} />
            </div>
            <div className="modal-list member-list">
              {people.map((person) => (
                <label className="member-option" key={person.id}>
                  <input
                    type="checkbox"
                    checked={selectedMembers.includes(person.id)}
                    onChange={(event) => setSelectedMembers((members) =>
                      event.target.checked ? [...members, person.id] : members.filter((id) => id !== person.id))}
                  />
                  <Avatar name={person.name} avatarUrl={person.avatarUrl} small onPreview={setLightbox} />
                  <span>{person.name}</span>
                </label>
              ))}
            </div>
            <button className="primary-button" type="submit">{uiTextPair('إنشاء المجموعة', 'Create group', language)}</button>
          </form>
        </Modal>
      )}

      {showSettings && (
        <ProfileModal
          user={user}
          dark={dark}
          fontSize={fontSize}
          language={language}
          onPreview={setLightbox}
          onClose={() => setShowSettings(false)}
          onSaved={(updated) => {
            setSession(getSessionToken(), updated)
            setUser(updated)
            setDark(updated.theme === 'dark')
            setShowSettings(false)
            notify(uiText('تم حفظ تخصيص حسابك', language))
          }}
          onUserUpdated={(updated) => {
            setSession(getSessionToken(), updated)
            setUser(updated)
          }}
          onFontSizeChange={(nextFontSize) => {
            setFontSize(nextFontSize)
            localStorage.setItem('chatFontSize', String(nextFontSize))
          }}
          notify={notify}
        />
      )}

      {showAdmin && roleLevel(user.role) >= 2 && (
        <AdminModal
          user={user}
          language={language}
          onClose={() => setShowAdmin(false)}
          notify={notify}
          onPreview={setLightbox}
          onDataChanged={refreshCommunityContent}
          onPlatformBannerChanged={setPlatformBanner}
        />
      )}

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox('')}>
          <button type="button" className="lightbox-close" aria-label="إغلاق" onClick={() => setLightbox('')}><X /></button>
          <img src={resolveAssetUrl(lightbox)} alt="الصورة الشخصية" onClick={(event) => event.stopPropagation()} />
        </div>
      )}

      <CallOverlay
        incomingCall={incomingCall}
        activeCall={activeCall}
        localStream={localStream}
        remoteStream={remoteStream}
        muted={muted}
        cameraEnabled={cameraEnabled}
        elapsedSeconds={elapsedSeconds}
        language={language}
        onAccept={acceptCall}
        onReject={rejectCall}
        onHangup={() => finishCall(
          activeCall?.direction === 'outgoing' && activeCall.phase === 'ringing' ? 'cancelled' : 'ended',
        )}
        onToggleMute={toggleMute}
        onToggleCamera={toggleCamera}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

export default App
