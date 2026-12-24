import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, Bookmark, Flag, Forward, MessageCircle, Mic,
  Moon, MoreVertical, Paperclip, Phone, Pin, Plus, Reply, Search, Send,
  Settings, Shield, Smile, Sun, Trash2, Video, X,
} from 'lucide-react'
import { api, connectSocket, setSession, socket } from './services/api'
import { roleLevel, TABS, uiText } from './constants/i18n'
import {
  bumpChatPreview, bumpConversationPreview, chatAvatar, chatTitle,
  dedupeChats, errorText, formatTime, resolveAssetUrl,
} from './utils/chat'
import Avatar from './components/common/Avatar'
import Modal from './components/common/Modal'
import StatusMark from './components/common/StatusMark'
import AuthScreen from './components/auth/AuthScreen'
import WelcomePane from './components/chat/WelcomePane'
import ContextMenu from './components/chat/ContextMenu'
import { AttachmentMessage, MessageText } from './components/chat/MessageContent'
import { ChatInfoModal, MessageInfoModal } from './components/modals/ChatModals'
import ProfileModal from './components/modals/ProfileModal'
import AdminModal from './components/modals/AdminModal'
import TabSidebar from './components/tabs/TabSidebar'
import './App.css'

function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('chatUser') || 'null') } catch { return null }
  })
  const currentUserId = user?.id
  const language = user?.language === 'en' ? 'en' : 'ar'
  const [dark, setDark] = useState(() => localStorage.getItem('chatTheme') !== 'light')
  const [tab, setTab] = useState('chats')
  const [chats, setChats] = useState([])
  const [selectedChat, setSelectedChat] = useState(null)
  const [messages, setMessages] = useState([])
  const [loadingChats, setLoadingChats] = useState(false)
  const [typing, setTyping] = useState(false)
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
  const [activeCall, setActiveCall] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)
  const [chatDetails, setChatDetails] = useState(null)
  const [messageDetails, setMessageDetails] = useState(null)
  const [messageSearch, setMessageSearch] = useState('')
  const [showMessageSearch, setShowMessageSearch] = useState(false)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedMessageIds, setSelectedMessageIds] = useState([])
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
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  const refreshCommunityContent = useCallback(async () => {
    try {
      const [announcementResponse, eventResponse] = await Promise.all([
        api.get('/api/announcements'),
        api.get('/api/community/events'),
      ])
      setAnnouncements(announcementResponse.data.announcements || [])
      setCommunityEvents(eventResponse.data.events || [])
    } catch (error) {
      notify(errorText(error))
    }
  }, [notify])

  const refreshStatuses = useCallback(async () => {
    try {
      const { data } = await api.get('/api/statuses')
      setStatuses(data.statuses || [])
    } catch (error) {
      notify(errorText(error))
    }
  }, [notify])

  const refreshCommunities = useCallback(async () => {
    try {
      const { data } = await api.get('/api/communities')
      setCommunities(data.communities || [])
    } catch (error) {
      notify(errorText(error))
    }
  }, [notify])

  const refreshCalls = useCallback(async () => {
    try {
      const { data } = await api.get('/api/calls')
      setCalls(data.calls || [])
    } catch (error) {
      notify(errorText(error))
    }
  }, [notify])

  const refreshChats = useCallback(async () => {
    if (!sessionStorage.getItem('accessToken')) return
    try {
      const { data } = await api.get('/api/chats')
      setChats(dedupeChats(data.chats))
    } catch (error) {
      notify(errorText(error))
    } finally {
      setLoadingChats(false)
    }
  }, [notify])

  useEffect(() => {
    const token = sessionStorage.getItem('accessToken')
    if (!token) return
    connectSocket(token)
    api.get('/api/users/me')
      .then(({ data }) => {
        setUser(data.user)
        setDark(data.user.theme === 'dark')
      })
      .catch(() => {
        setSession('', null)
        setUser(null)
      })
  }, [])

  useEffect(() => {
    const activeSocket = socket
    if (!user || !activeSocket) return undefined
    const onConversationUpdated = (summary) => {
      const conversationId = summary?.conversation_id ?? summary?.conversationId
      if (conversationId === undefined || String(conversationId) === String(selectedChat?.id)) return
      setChats((current) => bumpConversationPreview(
        current,
        conversationId,
        summary.last_message || 'مرفق',
        summary.last_message_time || new Date().toISOString(),
      ))
    }
    const onCallStarted = (payload) => {
      refreshCalls()
      notify(`${payload.callerName} · ${payload.type === 'video' ? uiText('مكالمة فيديو', language) : uiText('مكالمة صوتية', language)}`)
    }
    const onCallUpdated = () => refreshCalls()
    activeSocket.on('conversation_updated', onConversationUpdated)
    activeSocket.on('call_started', onCallStarted)
    activeSocket.on('call_updated', onCallUpdated)
    return () => {
      activeSocket.off('conversation_updated', onConversationUpdated)
      activeSocket.off('call_started', onCallStarted)
      activeSocket.off('call_updated', onCallUpdated)
    }
  }, [user, selectedChat?.id, language, notify, refreshCalls])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    api.get('/api/chats')
      .then(({ data }) => { if (active) setChats(dedupeChats(data.chats)) })
      .catch((error) => { if (active) notify(errorText(error)) })
      .finally(() => { if (active) setLoadingChats(false) })
    return () => { active = false }
  }, [user, notify])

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
      .catch((error) => { if (active) notify(errorText(error)) })
    return () => { active = false }
  }, [currentUserId, notify])

  useEffect(() => {
    if (!selectedChat) return undefined
    let active = true
    const chatId = selectedChat.id
    const activeSocket = socket
    const joinConversation = () => activeSocket?.emit('join_conversation', chatId)
    if (activeSocket?.connected) joinConversation()
    activeSocket?.on('connect', joinConversation)
    api.get(`/api/chats/${chatId}/messages`)
      .then(({ data }) => { if (active) setMessages(data.messages || []) })
      .catch((error) => notify(errorText(error)))

    const receive = (message) => {
      if (Number(message.chat_id) !== Number(chatId)) return
      setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message])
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
      setMessages((current) => current.map((item) => item.id === messageId ? { ...item, status: 'delivered' } : item))
    }
    const onSeen = ({ messageId }) => {
      setMessages((current) => current.map((item) => item.id === messageId ? { ...item, status: 'seen' } : item))
    }
    const onRemoved = ({ messageId }) => {
      setMessages((current) => current.map((item) => item.id === messageId ? {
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
  }, [selectedChat, currentUserId, notify])

  useEffect(() => {
    if (mediaRecorder.current && recordingChatId.current &&
        Number(recordingChatId.current) !== Number(selectedChat?.id)) {
      mediaRecorder.current.stop()
      setIsRecording(false)
    }
  }, [selectedChat?.id])

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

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
      notify(errorText(error))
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
      notify(errorText(error))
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
      notify(errorText(error))
    }
  }

  async function startCall(chat, type) {
    try {
      const { data } = await api.post('/api/calls', { chatId: chat.id, type })
      setActiveCall({
        ...data.call,
        startedAtMs: Date.now(),
        chatName: chatTitle(chat, user, language),
      })
      refreshCalls()
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function endActiveCall(status = 'ended') {
    if (!activeCall) return
    const durationSeconds = Math.max(0, Math.floor((Date.now() - activeCall.startedAtMs) / 1000))
    try {
      await api.patch(`/api/calls/${activeCall.id}`, { status, durationSeconds })
      refreshCalls()
    } catch (error) {
      notify(errorText(error))
    } finally {
      setActiveCall(null)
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
      setMessages((current) => current.some((item) => item.id === data.message.id) ? current : [...current, data.message])
      refreshChats()
    } catch (error) {
      setDraft(text)
      notify(errorText(error))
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
    const body = new FormData()
    body.append('file', file)
    if (text) body.append('text', text)
    if (reply) body.append('replyTo', String(reply.id))
    try {
      const { data } = await api.post(`/api/chats/${chatId}/upload`, body)
      if (Number(selectedChat?.id) === Number(chatId)) {
        setMessages((current) => current.some((item) => item.id === data.message.id) ? current : [...current, data.message])
      }
      setReply(null)
      refreshChats()
    } catch (error) {
      notify(errorText(error))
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
      notify(errorText(error))
    }
  }

  async function deleteMessage(message) {
    try {
      await api.delete(`/api/admin/messages/${message.id}`)
      setMessages((current) => current.map((item) => item.id === message.id ? {
        ...item, is_deleted: 1, text: 'تم حذف هذه الرسالة', file_url: null, file_name: null, file_type: null,
      } : item))
      notify('تم حذف الرسالة')
    } catch (error) {
      notify(errorText(error))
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
      notify(errorText(error))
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
      notify(errorText(error))
    }
  }

  async function showChatInfo(chat) {
    try {
      const { data } = await api.get(`/api/chats/${chat.id}/info`)
      setChatDetails(data)
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function toggleFavorite(chat) {
    try {
      const { data } = await api.post(`/api/chats/${chat.id}/favorite`)
      setSelectedChat((current) => current?.id === chat.id ? { ...current, is_favorite: data.favorite ? 1 : 0 } : current)
      await refreshChats()
      notify(data.favorite ? 'أضيفت إلى المفضلة' : 'أزيلت من المفضلة')
    } catch (error) {
      notify(errorText(error))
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
      notify(errorText(error))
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
      notify(errorText(error))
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
      notify(errorText(error))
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
      notify(errorText(error))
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

  async function deleteSelectedMessages() {
    const targets = messages.filter((message) => selectedMessageIds.includes(message.id))
    for (const message of targets) {
      try {
        await api.delete(`/api/admin/messages/${message.id}`)
        setMessages((current) => current.map((item) => item.id === message.id
          ? { ...item, is_deleted: 1, text: 'تم حذف هذه الرسالة', file_url: null, file_name: null, file_type: null }
          : item))
      } catch (error) {
        notify(`${message.sender_name}: ${errorText(error)}`)
      }
    }
    setSelectedMessageIds([])
    setSelectionMode(false)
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

  function logout() {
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
    setActiveCall(null)
    setSession('', null)
    setUser(null)
    setSelectedChat(null)
  }

  function activateTheme() {
    const theme = dark ? 'light' : 'dark'
    setDark(theme === 'dark')
    localStorage.setItem('chatTheme', theme)
    api.patch('/api/users/me', { theme })
      .then(({ data }) => setUser(data.user))
      .catch((error) => notify(errorText(error)))
  }

  async function changeLanguage() {
    const nextLanguage = language === 'en' ? 'ar' : 'en'
    try {
      const { data } = await api.patch('/api/users/me', { language: nextLanguage })
      setSession(sessionStorage.getItem('accessToken'), data.user)
      setUser(data.user)
    } catch (error) {
      notify(errorText(error))
    }
  }

  if (!user) {
    return (
      <AuthScreen
        dark={dark}
        onAuthenticated={(authenticatedUser) => {
          setUser(authenticatedUser)
          setDark(authenticatedUser.theme === 'dark')
        }}
      />
    )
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

  return (
    <div className={`app-shell ${dark ? 'dark' : ''}`} dir={language === 'en' ? 'ltr' : 'rtl'} style={{ '--user-accent': user.accentColor || '#128c7e' }}>
      <header className="top-header">
        <div className="header-brand">
          <img src="/a_tech_chat_logo.png" alt="" />
          <strong>A_TECH_CHAT</strong>
        </div>
        <div className="header-actions">
          <button type="button" className="icon-button language-toggle" title={uiText('تغيير اللغة', language)} onClick={changeLanguage}>
            {language === 'en' ? 'العربية' : 'English'}
          </button>
          <button type="button" className="icon-button" title={uiText(dark ? 'الوضع الفاتح' : 'الوضع الداكن', language)} onClick={activateTheme}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button type="button" className="icon-button" title={uiText('محادثة جديدة', language)} onClick={() => setShowNewChat(true)}>
            <Search />
          </button>
        </div>
      </header>

      {platformBanner && <div className="platform-banner">{platformBanner}</div>}
      <main className={`messenger ${selectedChat ? 'chat-open' : ''}`}>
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
          <button type="button" className="rail-profile" title={`${user.name} · ID ${user.id}`} onClick={() => setShowSettings(true)}>
            <Avatar name={user.name} avatarUrl={user.avatarUrl} onPreview={setLightbox} />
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
                    onClick={() => { setMessages([]); setSelectedChat(chat); setReply(null); setMessageSearch(''); setSelectionMode(false) }}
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
              <div className="conversation-header">
                <button type="button" className="icon-button mobile-back" onClick={() => setSelectedChat(null)}><ArrowLeft /></button>
                <Avatar key={activeConversation.id} name={activeTitle} avatarUrl={chatAvatar(activeConversation)} group={activeConversation.type === 'group'} small onPreview={setLightbox} />
                <div className="conversation-person">
                  <strong>{activeTitle}</strong>
                  <span>{typing ? uiText('يكتب الآن…', language) : activeConversation.type === 'group'
                    ? `${activeConversation.member_count || 0} ${language === 'en' ? 'members' : 'أعضاء'}`
                    : activeConversation.peer_is_online
                      ? uiText('متصل الآن', language)
                      : `${uiText('آخر ظهور', language)} ${formatTime(activeConversation.peer_last_seen, language) || uiText('غير متاح', language)}`}</span>
                </div>
                <div className="header-actions">
                  <button type="button" className="icon-button" title={uiText('مكالمة فيديو', language)} onClick={() => startCall(activeConversation, 'video')}><Video /></button>
                  <button type="button" className="icon-button" title={uiText('مكالمة صوتية', language)} onClick={() => startCall(activeConversation, 'audio')}><Phone /></button>
                  <button type="button" className="icon-button" title={uiText('بحث في المحادثة', language)} onClick={() => setShowMessageSearch((value) => !value)}><Search /></button>
                  <button type="button" className="icon-button" title={uiText('المزيد', language)} onClick={(event) => showContextMenu(event, 'chat', selectedChat)}><MoreVertical /></button>
                </div>
              </div>

              {showMessageSearch && (
                <div className="search-box conversation-search">
                  <Search size={16} />
                  <input autoFocus value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} placeholder={uiText('ابحث في المحادثة', language)} />
                  <button type="button" onClick={() => { setMessageSearch(''); setShowMessageSearch(false) }}><X size={15} /></button>
                </div>
              )}

              {selectionMode && (
                <div className="selection-toolbar">
                  <span>{language === 'en' ? `Selected ${selectedMessageIds.length} messages` : `تم تحديد ${selectedMessageIds.length} رسالة`}</span>
                  <button type="button" className="icon-button" disabled={!selectedMessageIds.length} onClick={deleteSelectedMessages}><Trash2 size={17} /></button>
                  <button type="button" className="icon-button" onClick={() => { setSelectionMode(false); setSelectedMessageIds([]) }}><X size={18} /></button>
                </div>
              )}

              {activeCall && (
                <div className="call-banner active-call-banner">
                  <span>
                    {activeCall.type === 'video' ? <Video size={14} /> : <Phone size={14} />}
                    {' '}{activeCall.chatName} · {language === 'en' ? 'Call logged (WebRTC media pending)' : 'تم تسجيل المكالمة (بث الصوت/الفيديو قيد التطوير)'}
                  </span>
                  <button type="button" className="call-end-btn" onClick={() => endActiveCall('ended')}>
                    {language === 'en' ? 'End' : 'إنهاء'}
                  </button>
                </div>
              )}

              <div
                className="message-area"
                onContextMenu={(event) => {
                  if (!event.target.closest('.message-bubble, button, a, input')) showContextMenu(event, 'background', selectedChat)
                }}
              >
                <div className="encryption-note"><span>🛡️</span> {uiText('الحسابات محمية بكلمة مرور وتأكيد البريد الإلكتروني', language)}</div>
                <div className="date-pill">{uiText('اليوم', language)}</div>
                {visibleMessages.map((message) => {
                  const isMine = String(message.sender_id) === String(currentUserId)
                  return (
                    <div
                      className={`message-line ${isMine ? 'outgoing' : 'incoming'} ${selectedMessageIds.includes(message.id) ? 'message-selected' : ''}`}
                      key={message.id}
                      onContextMenu={(event) => showContextMenu(event, 'message', message)}
                      onClick={() => selectionMode && setSelectedMessageIds((ids) =>
                        ids.includes(message.id) ? ids.filter((id) => id !== message.id) : [...ids, message.id])}
                      onTouchStart={(event) => { touchStartX.current = event.touches[0].clientX }}
                      onTouchEnd={(event) => {
                        if (touchStartX.current !== null && Math.abs(event.changedTouches[0].clientX - touchStartX.current) > 65) setReply(message)
                        touchStartX.current = null
                      }}
                    >
                      <article className={`message-bubble ${isMine ? 'mine' : ''}`}>
                        {!isMine && activeConversation.type === 'group' && (
                          <Avatar name={message.sender_name} avatarUrl={message.sender_avatar_url} small onPreview={setLightbox} />
                        )}
                        {message.reply_to && (() => {
                          const quoted = messages.find((item) => Number(item.id) === Number(message.reply_to))
                          return (
                            <div className="reply-quote">
                              <strong>{quoted?.sender_name || uiText('رسالة سابقة', language)}</strong>
                              <span>{quoted?.text || quoted?.file_name || uiText('مرفق', language)}</span>
                            </div>
                          )
                        })()}
                        {message.is_deleted ? <p className="deleted-message">{uiText(message.text, language)}</p> : message.file_url && (
                          <AttachmentMessage message={message} onPreview={setLightbox} />
                        )}
                        {!message.is_deleted && message.text && <MessageText text={message.text} />}
                        {(message.pinned || message.starred) && (
                          <div className="message-flags">
                            {message.pinned && <span><Pin size={12} /> {language === 'en' ? 'Pinned' : 'مثبتة'}</span>}
                            {message.starred && <span><Bookmark size={12} /> {language === 'en' ? 'Starred' : 'مميزة'}</span>}
                          </div>
                        )}
                        <footer>
                          <time>{formatTime(message.created_at, language)}</time>
                          {isMine && <StatusMark status={message.status} />}
                          <button type="button" className="message-action" title={uiText('رد', language)} onClick={() => setReply(message)}><Reply size={14} /></button>
                          {!isMine && <button type="button" className="message-action" title={uiText('الإبلاغ عن الرسالة', language)} onClick={() => reportMessage(message)}><Flag size={14} /></button>}
                          <button type="button" className="message-action" title={uiText('خيارات الرسالة', language)} onClick={(event) => showContextMenu(event, 'message', message)}><MoreVertical size={14} /></button>
                        </footer>
                        {message.reactions?.length > 0 && (
                          <div className="reaction-list">
                            {[...new Set(message.reactions.map((reaction) => reaction.emoji))].map((emoji) => {
                              const reactions = message.reactions.filter((reaction) => reaction.emoji === emoji)
                              return (
                                <button
                                  type="button"
                                  key={emoji}
                                  onClick={() => reactToMessage(message, emoji)}
                                  className={reactions.some((reaction) => Number(reaction.userId ?? reaction.user_id) === Number(user.id)) ? 'reacted' : ''}
                                >
                                  {emoji} {reactions.length}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </article>
                    </div>
                  )
                })}
                <div ref={messagesEnd} />
              </div>

              {reply && (
                <div className="reply-bar">
                  <div><Reply size={17} /><span><b>{language === 'en' ? 'Replying to' : 'الرد على'}</b><small>{reply.text || reply.file_name || uiText('ملف', language)}</small></span></div>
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
          ) : (
            <WelcomePane onNewChat={() => setShowNewChat(true)} language={language} />
          )}
        </section>
      </main>

      <ContextMenu
        contextMenu={contextMenu}
        user={user}
        currentUserId={currentUserId}
        language={language}
        onClose={() => setContextMenu(null)}
        onReact={reactToMessage}
        onMessageDetails={setMessageDetails}
        onReply={setReply}
        onCopy={copyMessage}
        onForward={setForwardingMessage}
        onToggleFlag={toggleMessageFlag}
        onStartSelect={(id) => {
          setSelectionMode(true)
          setSelectedMessageIds((ids) => id ? (ids.includes(id) ? ids : [...ids, id]) : [])
        }}
        onDeleteMessage={deleteMessage}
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
        <Modal title={uiText('إعادة توجيه', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setForwardingMessage(null)}>
          <div className="modal-list">
            {chats.filter((chat) => Number(chat.id) !== Number(selectedChat?.id)).map((chat) => (
              <button type="button" className="chat-row" key={chat.id} onClick={() => forwardMessage(forwardingMessage, chat.id)}>
                <Avatar name={chatTitle(chat, user)} avatarUrl={chatAvatar(chat)} group={chat.type === 'group'} />
                <div className="chat-row-copy">
                  <strong>{chatTitle(chat, user, language)}</strong>
                  <span>{language === 'en' ? 'Forward to this chat' : 'إرسال الرسالة إلى هذه الدردشة'}</span>
                </div>
                <Forward size={17} />
              </button>
            ))}
            {chats.length <= 1 && <p className="modal-hint">{uiText('لا توجد محادثة أخرى لإرسال الرسالة إليها.', language)}</p>}
          </div>
        </Modal>
      )}

      {showNewChat && (
        <Modal title={uiText('محادثة جديدة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => { setShowNewChat(false); setPeople([]); setSearch('') }}>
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
        <Modal title={uiText('إنشاء مجموعة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setShowGroup(false)}>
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
            <button className="primary-button" type="submit">{language === 'en' ? 'Create group' : 'إنشاء المجموعة'}</button>
          </form>
        </Modal>
      )}

      {showSettings && (
        <ProfileModal
          user={user}
          dark={dark}
          language={language}
          onPreview={setLightbox}
          onClose={() => setShowSettings(false)}
          onSaved={(updated) => {
            setSession(sessionStorage.getItem('accessToken'), updated)
            setUser(updated)
            setDark(updated.theme === 'dark')
            setShowSettings(false)
            notify(uiText('تم حفظ تخصيص حسابك', language))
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

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

export default App
