import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, Check, CheckCheck, CircleDot,
  FileText, MessageCircle, Mic, MoreVertical, Paperclip, Phone, Plus,
  Reply, Search, Send, Smile, Sun, Moon, UsersRound, Video, X, Clock3,
  UserRound, Settings, Shield, LockKeyhole, CheckCircle2, Ban,
  Copy, Flag, Trash2, CalendarDays,
  Bookmark, Pin, Info, Forward, CheckSquare, Download, ExternalLink,
  Mail, MapPin, AlignLeft, Hash, Camera, ImagePlus, Save, BadgeCheck,
} from 'lucide-react'
import { api, connectSocket, setSession, socket } from './services/api'
import './App.css'

const TABS = [
  { id: 'chats', label: 'الدردشات', icon: MessageCircle },
  { id: 'updates', label: 'التحديثات', icon: CircleDot },
  { id: 'communities', label: 'المجتمعات', icon: UsersRound },
  { id: 'calls', label: 'المكالمات', icon: Phone },
]

const ENGLISH_UI_TEXT = {
  'الدردشات': 'Chats',
  'التحديثات': 'Updates',
  'المجتمعات': 'Communities',
  'المكالمات': 'Calls',
  'محادثة جديدة': 'New chat',
  'مجموعة جديدة': 'New group',
  'مجموعة': 'Group',
  'محادثة': 'Chat',
  'تغيير اللغة': 'Change language',
  'الوضع الفاتح': 'Light mode',
  'الوضع الداكن': 'Dark mode',
  'التنقل الرئيسي': 'Main navigation',
  'لوحة الإدارة': 'Admin panel',
  'الإعدادات': 'Settings',
  'تسجيل الخروج': 'Log out',
  'المزيد': 'More',
  'إضافة حالة': 'Add status',
  'مجتمع جديد': 'New community',
  'مكالمة جديدة': 'New call',
  'الحالة': 'Status',
  'شارك لحظاتك مع جهات اتصالك.': 'Share moments with your contacts.',
  'اجمع مجموعاتك في مكان واحد.': 'Bring your groups together in one place.',
  'ابقَ على تواصل صوتيًا ومرئيًا.': 'Stay connected by voice and video.',
  'إدارة الحالات قريبًا': 'Status management is coming soon',
  'إدارة المجتمعات قريبًا': 'Community management is coming soon',
  'سجل المكالمات قريبًا': 'Call history is coming soon',
  'ابحث في الدردشات': 'Search chats',
  'ابحث في المحادثة': 'Search in conversation',
  'الكل': 'All',
  'غير مقروءة': 'Unread',
  'المفضلة': 'Favorites',
  'المجموعات': 'Groups',
  'جارٍ تحميل المحادثات…': 'Loading chats…',
  'ابدأ المحادثة': 'Start a conversation',
  'لا توجد محادثات مطابقة': 'No matching chats',
  'حالَتك: متصل': 'Status: online',
  'متصل الآن': 'Online',
  'غير متاح': 'Unavailable',
  'يكتب الآن…': 'Typing…',
  'مكالمة فيديو': 'Video call',
  'مكالمة صوتية': 'Voice call',
  'الرسائل والمكالمات محمية بالتشفير من طرف إلى طرف': 'Messages and calls are end-to-end encrypted',
  'اليوم': 'Today',
  'رد': 'Reply',
  'الإبلاغ عن الرسالة': 'Report message',
  'خيارات الرسالة': 'Message options',
  'إيموجي': 'Emoji',
  'مرفقات': 'Attachments',
  'اكتب رسالة': 'Type a message',
  'إرسال': 'Send',
  'رسالة صوتية': 'Voice message',
  'جارٍ تسجيل مقطع صوتي': 'Recording voice message',
  'إيقاف التسجيل': 'Stop recording',
  'تم تحديد': 'Selected',
  'رسالة': 'messages',
  'معلومات جهة الاتصال / المجموعة': 'Contact / group info',
  'تحديد الرسائل': 'Select messages',
  'سمة الدردشة': 'Chat theme',
  'إضافة إلى المفضلة': 'Add to favorites',
  'إزالة من المفضلة': 'Remove from favorites',
  'تصدير الدردشة': 'Export chat',
  'مسح الدردشة من قائمتي': 'Clear chat for me',
  'حذف الدردشة من قائمتي': 'Remove chat from my list',
  'تم حذف هذه الرسالة': 'This message was deleted',
  'حفظ باسم…': 'Save as…',
  'فتح باستخدام': 'Open with',
  'معلومات الرسالة': 'Message info',
  'نسخ': 'Copy',
  'إعادة توجيه': 'Forward',
  'تثبيت': 'Pin',
  'إلغاء التثبيت': 'Unpin',
  'تمييز بنجمة': 'Star',
  'إزالة النجمة': 'Remove star',
  'تحديد': 'Select',
  'حذف الرسالة': 'Delete message',
  'لا توجد محادثة أخرى لإرسال الرسالة إليها.': 'No other chat to forward this message to.',
  'الملف الشخصي': 'Profile',
  'جارٍ الحفظ…': 'Saving…',
  'حفظ': 'Save',
  'تعديل الغلاف': 'Edit cover',
  'تعديل الصورة الشخصية': 'Edit profile photo',
  'أضف نبذة قصيرة عنك': 'Add a short bio',
  'الاسم الظاهر': 'Display name',
  'اسمك': 'Your name',
  'معرّف المستخدم': 'User ID',
  'الرتبة الحالية': 'Current rank',
  'عضو': 'Member',
  'مراقب': 'Moderator',
  'كبير المراقبين': 'Senior Moderator',
  'مشرف': 'Supervisor',
  'رئيس قسم الإشراف': 'Head of Moderation',
  'مساعد إداري': 'Administrative Assistant',
  'قائد الساحة': 'Community Manager',
  'مساعد المؤسس': 'Founder Assistant',
  'المؤسس': 'Founder',
  'المستوى': 'Level',
  'مجمّدة': 'Frozen',
  'الوصف / النبذة': 'Bio',
  'اكتب نبذة قصيرة عنك': 'Write a short bio',
  'البريد الإلكتروني': 'Email address',
  'موثّق': 'Verified',
  'غير موثّق': 'Not verified',
  'الموقع أو ملاحظات': 'Location or notes',
  'اختياري': 'Optional',
  'المظهر': 'Appearance',
  'فاتح': 'Light',
  'داكن': 'Dark',
  'لون الواجهة': 'Accent color',
  'لون مخصص': 'Custom color',
  'تغيير كلمة المرور': 'Change password',
  'كلمة المرور الحالية': 'Current password',
  'كلمة المرور الجديدة (10 أحرف على الأقل)': 'New password (at least 10 characters)',
  'تحديث كلمة المرور': 'Update password',
  'اختر صورة صالحة لا يتجاوز حجمها 10 ميجابايت': 'Choose a valid image under 10 MB',
  'تم تغيير كلمة المرور': 'Password changed',
  'تم حفظ تخصيص حسابك': 'Profile preferences saved',
  'إضافة تفاعل': 'Add reaction',
  'اكتب رمزًا تعبيريًا للتفاعل:': 'Enter an emoji reaction:',
  'تم نسخ معرّف العضو': 'User ID copied',
  'تعذر نسخ المعرّف من هذا المتصفح': 'Could not copy the ID in this browser',
  'الأعضاء والصلاحيات': 'Members and permissions',
  'البلاغات': 'Reports',
  'فريق الإشراف': 'Moderation team',
  'الإعلانات': 'Announcements',
  'الفعاليات': 'Events',
  'سجل الإدارة': 'Admin log',
  'إعدادات المنصة': 'Platform settings',
  'الأعضاء': 'Members',
  'موثقون': 'Verified',
  'المحادثات': 'Chats',
  'الرسائل': 'Messages',
  'إدارة الأعضاء والرتب': 'Manage members and ranks',
  'رتبة الإدارة': 'Administrator',
  'ابحث عن مستخدم': 'Search users',
  'جارٍ تحميل لوحة الإدارة…': 'Loading admin panel…',
  'بريد مؤكد': 'Email verified',
  'غير مؤكد': 'Unverified',
  'نشط': 'Active',
  'موقوف': 'Suspended',
  'إيقاف الحساب': 'Suspend account',
  'إعادة تفعيل الحساب': 'Reactivate account',
  'توجيه إنذار': 'Issue warning',
  'إرسال تذكير تأكيد الحساب': 'Send account verification reminder',
  'حذف العضو وبياناته نهائيًا': 'Permanently delete member and data',
  'إلغاء تجميد الرتبة': 'Unfreeze rank',
  'تجميد الرتبة': 'Freeze rank',
  'مؤسس محمي': 'Founder protected',
  'لا يوجد مستخدمون مطابقون.': 'No matching users.',
  'بلاغات الأعضاء': 'Member reports',
  'بلاغات وإنذارات لكل عضو': 'Reports and warnings per member',
  'المفتوح:': 'Open:',
  'تمت المراجعة': 'Reviewed',
  'إغلاق البلاغ': 'Dismiss report',
  'لا توجد بلاغات مسجلة.': 'No reports found.',
  'متابعة فريق الإشراف': 'Moderation team oversight',
  'بلاغات:': 'Reports:',
  'إنذارات:': 'Warnings:',
  'إنذار': 'Warn',
  'لا يوجد أعضاء في فريق الإشراف.': 'No moderators found.',
  'إعلانات عامة': 'Public announcements',
  'لرتبة 5 فأعلى': 'Rank 5 and above',
  'لقائد الساحة فأعلى': 'Community manager and above',
  'عنوان الإعلان': 'Announcement title',
  'نص الإعلان': 'Announcement text',
  'نشر الإعلان': 'Publish announcement',
  'حذف الإعلان': 'Delete announcement',
  'فعاليات المجتمع': 'Community events',
  'اسم الفعالية': 'Event name',
  'التفاصيل': 'Details',
  'إنشاء فعالية': 'Create event',
  'دون موعد محدد': 'Unscheduled',
  'حذف الفعالية': 'Delete event',
  'آخر': 'Latest',
  'إجراء': 'actions',
  'تعديل المؤسس فقط': 'Founder-only setting',
  'اتركه فارغًا لإخفاء الشريط': 'Leave empty to hide the banner',
  'معلومات المجموعة': 'Group information',
  'معلومات جهة الاتصال': 'Contact information',
  'أعضاء': 'members',
  'آخر ظهور': 'Last seen',
  'المرسل:': 'Sender:',
  'وقت الإرسال:': 'Sent:',
  'حالة القراءة:': 'Read status:',
  'تمت القراءة': 'Read',
  'تم التسليم': 'Delivered',
  'تم الإرسال': 'Sent',
  'شريط الإعلان العام': 'Public announcement banner',
  'حفظ الإعدادات': 'Save settings',
  'تم نشر الإعلان': 'Announcement published',
  'تم إنشاء الفعالية': 'Event created',
  'تم تحديث إعدادات المنصة': 'Platform settings updated',
  'تم حذف العنصر': 'Item deleted',
  'تم تسجيل الإنذار': 'Warning recorded',
  'تم إرسال طلب تأكيد البريد؛ لن يُوقف الحساب تلقائيًا، ولا يمكنه تسجيل الدخول قبل التأكيد.': 'Verification email sent. The account will not be suspended automatically, but cannot sign in until verified.',
  'تم حذف العضو وبياناته نهائيًا': 'Member and data permanently deleted',
  'سبب توجيه إنذار إلى': 'Reason for warning',
  'حذف نهائي لا يمكن التراجع عنه. اكتب بريد العضو للتأكيد:': 'This deletion cannot be undone. Enter the member email to confirm:',
  'مفتوح': 'Open',
  'تمت مراجعته': 'Reviewed',
  'مغلق': 'Dismissed',
  'ابدأ محادثة': 'Start chatting',
  'محادثاتك واتصالاتك الشخصية مشفرة من طرف إلى طرف': 'Your personal chats and calls are end-to-end encrypted',
  'تم الإنشاء بواسطة VEXO': 'Created by VEXO',
  'رسالة سابقة': 'Previous message',
  'ملف': 'File',
  'مرفق': 'Attachment',
  'مثال: العائلة': 'e.g. Family',
  'ابحث بالاسم أو البريد': 'Search by name or email',
  'ابحث عن أعضاء': 'Search members',
  'اكتب اسمًا أو بريدًا للبحث بين المستخدمين.': 'Search users by name or email.',
  'اسم المجموعة': 'Group name',
  'إنشاء مجموعة': 'Create group',
  'إغلاق الدردشة': 'Close chat',
  'حدد رسائل متعددة': 'Select multiple messages',
  'العربية': 'Arabic',
  'English': 'English',
  'بيانات الطرف الآخر غير متاحة': 'Peer details unavailable',
  'محادثة غير صالحة': 'Invalid conversation',
}

function uiText(text, language) {
  return language === 'en' ? ENGLISH_UI_TEXT[text] || text : text
}

const ROLE_CHOICES = [
  { role: 'user', label: 'عضو', level: 0 },
  { role: 'moderator', label: 'مراقب · 1', level: 1 },
  { role: 'senior_moderator', label: 'كبير المراقبين · 2', level: 2 },
  { role: 'supervisor', label: 'مشرف · 3', level: 3 },
  { role: 'head_of_moderation', label: 'رئيس قسم الإشراف · 4', level: 4 },
  { role: 'administrative_assistant', label: 'مساعد إداري · 5', level: 5 },
  { role: 'arena_leader', label: 'قائد الساحة · 6', level: 6 },
  { role: 'founder_assistant', label: 'مساعد المؤسس · 7', level: 7 },
  { role: 'founder', label: 'المؤسس · 8', level: 8 },
]

function roleLevel(role) {
  return ROLE_CHOICES.find((item) => item.role === role)?.level || 0
}

function canManageRole(actor, target) {
  return actor.id !== target.id && roleLevel(target.role) < roleLevel(actor.role)
}

function assignableRoles(actor, target) {
  const maximum = actor.role === 'founder' ? 7
    : actor.role === 'founder_assistant' ? 6
      : actor.role === 'administrative_assistant' ? 4
        : actor.role === 'head_of_moderation' ? 2 : -1
  return ROLE_CHOICES.filter(({ role, level }) =>
    role !== 'founder' && level <= maximum &&
    roleLevel(target.role) < roleLevel(actor.role),
  )
}

function errorText(error) {
  return error.response?.data?.error || 'تعذر الاتصال بالسيرفر. تأكد أنه يعمل على المنفذ 3000.'
}

function resolveAssetUrl(url) {
  if (!url) return ''
  if (/^(blob:|data:|https?:\/\/)/i.test(url)) return url
  return `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}${url}`
}

function chatTitle(chat, currentUser, language = 'ar') {
  if (chat?.type === 'group') return chat.name || uiText('مجموعة', language)
  if (!chat?.peer_name || chat.peer_id == null) return uiText('بيانات الطرف الآخر غير متاحة', language)
  if (String(chat.peer_id) === String(currentUser?.id)) return uiText('محادثة غير صالحة', language)
  return chat.peer_name === currentUser?.name
    ? `${chat.peer_name} · #${chat.peer_id}`
    : chat.peer_name
}

function chatAvatar(chat) {
  return chat?.type === 'direct' ? chat.peer_avatar : null
}

function dedupeChats(chats) {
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

function bumpChatPreview(chats, message) {
  return bumpConversationPreview(
    chats,
    message.chat_id,
    message.text || message.file_name || 'مرفق',
    message.created_at || new Date().toISOString(),
  )
}

function bumpConversationPreview(chats, conversationId, lastMessage, lastMessageTime) {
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

function AuthScreen({ dark, onAuthenticated }) {
  const [contact, setContact] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [mode, setMode] = useState('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        await api.post('/api/auth/register', { name, email: contact, password })
        setMode('verify')
      } else if (mode === 'verify') {
        const { data } = await api.post('/api/auth/otp/verify', {
          email: contact,
          code,
        })
        setSession(data.token, data.user)
        connectSocket(data.token)
        onAuthenticated(data.user)
      } else {
        const { data } = await api.post('/api/auth/login', {
          email: contact,
          password,
        })
        setSession(data.token, data.user)
        connectSocket(data.token)
        onAuthenticated(data.user)
      }
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  async function resendCode() {
    setBusy(true)
    setError('')
    try {
      await api.post('/api/auth/otp/request', { email: contact })
      setError('تم إرسال رمز تحقق جديد إلى بريدك.')
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  async function switchToVerification() {
    setBusy(true)
    setError('')
    try {
      await api.post('/api/auth/otp/request', { email: contact })
      setMode('verify')
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={`auth-page ${dark ? 'dark' : ''}`} dir="rtl">
      <div className="auth-brand">
        <img src="/a_tech_chat_logo.png" alt="A_TECH_CHAT" />
        <span>A_TECH_CHAT</span>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-mark"><MessageCircle size={30} /></div>
        <h1>{mode === 'verify' ? 'أكد بريدك الإلكتروني' : mode === 'register' ? 'إنشاء حساب' : 'تسجيل الدخول'}</h1>
        <p>{mode === 'verify' ? `أدخل الرمز الذي وصلك على ${contact}` : 'الدخول محمي بكلمة مرور وتأكيد البريد الإلكتروني.'}</p>
        {mode !== 'verify' ? (
          <>
            {mode === 'register' && <label>
              الاسم
              <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="اسمك" />
            </label>}
            <label>
              البريد الإلكتروني
              <input
                autoFocus
                required
                type="email"
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                placeholder="name@example.com"
                dir="ltr"
              />
            </label>
            <label>
              كلمة المرور
              <input
                required
                minLength={mode === 'register' ? 10 : 1}
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={mode === 'register' ? '10 أحرف على الأقل' : 'كلمة المرور'}
                dir="ltr"
              />
            </label>
          </>
        ) : (
          <label>
            رمز التحقق
            <input
              autoFocus
              required
              maxLength={6}
              inputMode="numeric"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              dir="ltr"
              className="otp-input"
            />
          </label>
        )}
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button auth-submit" disabled={busy}>
          {busy ? <span className="spinner" /> : mode === 'verify' ? 'تأكيد البريد والدخول' : mode === 'register' ? 'إنشاء الحساب وإرسال الرمز' : 'تسجيل الدخول'}
        </button>
        {mode === 'verify' && <>
          <button type="button" className="text-button" disabled={busy} onClick={resendCode}>إعادة إرسال رمز التحقق</button>
          <button type="button" className="text-button" onClick={() => setMode('register')}>العودة للتسجيل</button>
        </>}
        {mode !== 'verify' && <button type="button" className="text-button" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login') }}>
          {mode === 'login' ? 'إنشاء حساب جديد' : 'لديك حساب؟ تسجيل الدخول'}
        </button>}
        {mode === 'login' && <button type="button" className="text-button" disabled={busy} onClick={switchToVerification}>لم تؤكد بريدك؟ أرسل رمز التحقق</button>}
      </form>
      <p className="auth-footnote">سيصلك رمز التحقق عبر بريدك الحقيقي بعد إعداد SMTP على السيرفر.</p>
    </main>
  )
}

function StatusMark({ status }) {
  if (status === 'pending') return <Clock3 size={14} />
  if (status === 'delivered' || status === 'seen' || status === 'read') {
    return <CheckCheck size={16} className={status === 'seen' || status === 'read' ? 'read-mark' : ''} />
  }
  return <Check size={15} />
}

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
  const [platformBanner, setPlatformBanner] = useState('')
  const [groupName, setGroupName] = useState('')
  const [selectedMembers, setSelectedMembers] = useState([])
  const [toast, setToast] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [callState, setCallState] = useState('')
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
    activeSocket.on('conversation_updated', onConversationUpdated)
    return () => activeSocket.off('conversation_updated', onConversationUpdated)
  }, [user, selectedChat?.id])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    api.get('/api/chats')
      .then(({ data }) => {
        if (active) setChats(dedupeChats(data.chats))
      })
      .catch((error) => {
        if (active) notify(errorText(error))
      })
      .finally(() => {
        if (active) setLoadingChats(false)
      })
    return () => { active = false }
  }, [user, notify])

  useEffect(() => {
    if (!currentUserId) return undefined
    let active = true
    Promise.all([api.get('/api/announcements'), api.get('/api/community/events')])
      .then(([announcementResponse, eventResponse]) => {
        if (!active) return
        setAnnouncements(announcementResponse.data.announcements || [])
        setCommunityEvents(eventResponse.data.events || [])
      })
      .catch((error) => {
        if (active) notify(errorText(error))
      })
    return () => { active = false }
  }, [currentUserId, notify])

  useEffect(() => {
    if (!currentUserId) return undefined
    let active = true
    api.get('/api/platform/settings')
      .then(({ data }) => {
        if (active) setPlatformBanner(data.settings?.announcement_banner || '')
      })
      .catch((error) => {
        if (active) notify(errorText(error))
      })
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
      .then(({ data }) => {
        if (active) setMessages(data.messages || [])
      })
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
    const onReaction = ({ messageId, userId, emoji, active }) => {
      setMessages((current) => current.map((item) => {
        if (Number(item.id) !== Number(messageId)) return item
        const reactions = (item.reactions || []).filter((reaction) => Number(reaction.userId ?? reaction.user_id) !== Number(userId))
        if (active) reactions.push({ userId, emoji })
        return { ...item, reactions }
      }))
    }
    const onFlag = ({ messageId, userId, flag, active }) => {
      if (Number(userId) !== Number(currentUserId)) return
      setMessages((current) => current.map((item) => Number(item.id) === Number(messageId)
        ? { ...item, [flag === 'pin' ? 'pinned' : 'starred']: active }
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
    if (!value.trim()) {
      setPeople([])
      return
    }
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
      const chat = {
        ...data.chat,
        peer_id: person.id,
        peer_name: person.name,
        peer_avatar: person.avatarUrl,
        peer_is_online: person.isOnline,
        peer_last_seen: person.lastSeen,
      }
      setShowNewChat(false)
      setSearch('')
      setSelectedChat(chat)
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
      const chat = { ...data.chat, type: 'group' }
      setShowGroup(false)
      setGroupName('')
      setSelectedMembers([])
      setTab('chats')
      setSelectedChat(chat)
      await refreshChats()
    } catch (error) {
      notify(errorText(error))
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
    const currentIndex = themes.indexOf(chat.chat_theme || 'dark')
    const theme = themes[(currentIndex + 1) % themes.length]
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
    setContextMenu(null)
  }

  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.text || '')
      notify('تم نسخ الرسالة')
    } catch {
      notify('تعذر نسخ الرسالة من هذا المتصفح')
    }
    setContextMenu(null)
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
          if (!blob.size) {
            notify('لم يتم تسجيل صوت؛ حاول مرة أخرى')
            return
          }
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
      recorder.onerror = () => {
        recorder.onstop = null
        stream.getTracks().forEach((track) => track.stop())
        recordingStream.current = null
        mediaRecorder.current = null
        recordingChatId.current = null
        recordingChunks.current = []
        setIsRecording(false)
        notify('تعذر تسجيل الصوت؛ تحقق من إذن الميكروفون')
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

  if (!user) return <AuthScreen dark={dark} onAuthenticated={(authenticatedUser) => {
    setUser(authenticatedUser)
    setDark(authenticatedUser.theme === 'dark')
  }} />

  const activeTab = TABS.find((item) => item.id === tab)
  const activeChat = chats.find((chat) => String(chat.id) === String(selectedChat?.id))
  const activeConversation = activeChat ? { ...selectedChat, ...activeChat } : selectedChat
  const activeTitle = activeConversation
    ? chatTitle(activeConversation, user, language)
    : uiText('محادثة جديدة', language)
  const isMobileChat = Boolean(selectedChat)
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
          <button type="button" className="icon-button language-toggle" title={uiText('تغيير اللغة', language)} onClick={changeLanguage}>{language === 'en' ? 'العربية' : 'English'}</button>
          <button className="icon-button" title={uiText(dark ? 'الوضع الفاتح' : 'الوضع الداكن', language)} onClick={activateTheme}>{dark ? <Sun /> : <Moon />}</button>
          <button className="icon-button" title={uiText('محادثة جديدة', language)} onClick={() => setShowNewChat(true)}><Search /></button>
        </div>
      </header>

      {platformBanner && <div className="platform-banner">{platformBanner}</div>}
      <main className={`messenger ${isMobileChat ? 'chat-open' : ''}`}>
        <nav className="navigation-rail" aria-label={uiText('التنقل الرئيسي', language)}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`rail-button ${tab === id ? 'selected' : ''}`} title={uiText(label, language)}
              aria-label={uiText(label, language)} onClick={() => { setTab(id); setSelectedChat(null) }}>
              <Icon size={21} />
            </button>
          ))}
          <div className="rail-spacer" />
          {roleLevel(user.role) >= 2 && <button type="button" className="rail-button admin-trigger" title={uiText('لوحة الإدارة', language)} aria-label={uiText('لوحة الإدارة', language)} onClick={() => setShowAdmin(true)}><Shield size={20} /></button>}
          <button type="button" className="rail-button" title={uiText('الإعدادات', language)} aria-label={uiText('الإعدادات', language)} onClick={() => setShowSettings(true)}><Settings size={20} /></button>
          <button type="button" className="rail-profile" title={`${user.name} · ID ${user.id}`} onClick={() => setShowSettings(true)}>
            <Avatar name={user.name} avatarUrl={user.avatarUrl} onPreview={setLightbox} />
          </button>
          <button type="button" className="rail-logout" title={uiText('تسجيل الخروج', language)} onClick={logout}><ArrowUpRight size={17} /></button>
        </nav>
        <aside className="sidebar">
          <div className="sidebar-title">
            <h1>{tab === 'chats' ? uiText('الدردشات', language) : uiText(activeTab?.label, language)}</h1>
            <div className="sidebar-tools">
              <button className="icon-button" title={uiText('محادثة جديدة', language)} onClick={() => setShowNewChat(true)}><MessageCircle /></button>
              <button className="icon-button" title={uiText('مجموعة جديدة', language)} onClick={() => setShowGroup(true)}><Plus /></button>
            </div>
          </div>
          {tab === 'chats' && (
            <>
              <div className="search-box">
                <Search size={17} />
                <input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder={uiText('ابحث في الدردشات', language)} />
                {chatSearch && <button onClick={() => setChatSearch('')}><X size={15} /></button>}
              </div>
              <div className="filter-chips">
                {[['all', 'الكل'], ['unread', 'غير مقروءة'], ['favorite', 'المفضلة'], ['groups', 'المجموعات']].map(([value, label]) => (
                  <button type="button" key={value} className={chatFilter === value ? 'selected' : ''} onClick={() => setChatFilter(value)}>{uiText(label, language)}</button>
                ))}
              </div>
              <div className="chat-list">
                {loadingChats ? <div className="empty-sidebar">{uiText('جارٍ تحميل المحادثات…', language)}</div> :
                  visibleChats.map((chat) => (
                    <button className={`chat-row ${selectedChat?.id === chat.id ? 'active' : ''}`} key={chat.id}
                      onContextMenu={(event) => showContextMenu(event, 'chat', chat)}
                      onClick={() => { setMessages([]); setSelectedChat(chat); setReply(null); setMessageSearch(''); setSelectionMode(false) }}>
                      <Avatar name={chatTitle(chat, user, language)} avatarUrl={chatAvatar(chat)} group={chat.type === 'group'} onPreview={setLightbox} />
                      <div className="chat-row-copy">
                        <div className="row-title"><strong>{chatTitle(chat, user, language)}</strong><time>{formatTime(chat.last_message_time, language)}</time></div>
                        <div className="row-last">
                          {chat.last_message && <span>{chat.last_message}</span>}
                          {!chat.last_message && <span>{uiText('ابدأ المحادثة', language)}</span>}
                          {Number(chat.unread_count) > 0 && <b className="unread-badge">{chat.unread_count}</b>}
                          {chat.is_favorite ? <Bookmark size={13} className="favorite-mark" /> : null}
                        </div>
                      </div>
                    </button>
                  ))}
                {visibleChats.length === 0 && !loadingChats && <div className="empty-sidebar"><MessageCircle size={28} /><span>{chats.length ? uiText('لا توجد محادثات مطابقة', language) : uiText('محادثة جديدة', language)}</span></div>}
              </div>
            </>
          )}
          {tab !== 'chats' && <TabSidebar tab={tab} onSelectTab={setTab} onAction={notify} announcements={announcements} events={communityEvents} language={language} />}
          <div className="sidebar-footer">
            <span className="online-dot" /> {uiText('حالَتك: متصل', language)}
            <span className="sidebar-user-name">{user.name}</span>
          </div>
        </aside>

        <section className={`conversation theme-${selectedChat?.chat_theme || 'dark'}`}>
          {selectedChat ? (
            <>
              <div className="conversation-header">
                <button className="icon-button mobile-back" onClick={() => setSelectedChat(null)}><ArrowLeft /></button>
                <Avatar key={activeConversation.id} name={activeTitle} avatarUrl={chatAvatar(activeConversation)} group={activeConversation.type === 'group'} small onPreview={setLightbox} />
                <div className="conversation-person">
                  <strong>{activeTitle}</strong>
                  <span>{typing ? uiText('يكتب الآن…', language) : activeConversation.type === 'group'
                    ? `${activeConversation.member_count || 0} ${language === 'en' ? 'members' : 'أعضاء'}`
                    : activeConversation.peer_is_online
                      ? uiText('متصل الآن', language)
                      : `${language === 'en' ? 'Last seen' : 'آخر ظهور'} ${formatTime(activeConversation.peer_last_seen, language) || uiText('غير متاح', language)}`}</span>
                </div>
                <div className="header-actions">
                  <button className="icon-button" title={uiText('مكالمة فيديو', language)} onClick={() => setCallState(uiText('مكالمة فيديو', language))}><Video /></button>
                  <button className="icon-button" title={uiText('مكالمة صوتية', language)} onClick={() => setCallState(uiText('مكالمة صوتية', language))}><Phone /></button>
                  <button className="icon-button" title={uiText('بحث في المحادثة', language)} onClick={() => setShowMessageSearch((value) => !value)}><Search /></button>
                  <button className="icon-button" title={uiText('المزيد', language)} onClick={(event) => showContextMenu(event, 'chat', selectedChat)}><MoreVertical /></button>
                </div>
              </div>
              {showMessageSearch && <div className="search-box conversation-search"><Search size={16} /><input autoFocus value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} placeholder={uiText('ابحث في المحادثة', language)} /><button type="button" onClick={() => { setMessageSearch(''); setShowMessageSearch(false) }}><X size={15} /></button></div>}
              {selectionMode && <div className="selection-toolbar">
                <span>{language === 'en' ? `Selected ${selectedMessageIds.length} messages` : `تم تحديد ${selectedMessageIds.length} رسالة`}</span>
                <button type="button" className="icon-button" disabled={!selectedMessageIds.length} onClick={deleteSelectedMessages}><Trash2 size={17} /></button>
                <button type="button" className="icon-button" onClick={() => { setSelectionMode(false); setSelectedMessageIds([]) }}><X size={18} /></button>
              </div>}
              <div className="message-area" onContextMenu={(event) => {
                if (!event.target.closest('.message-bubble, button, a, input')) {
                  showContextMenu(event, 'background', selectedChat)
                }
              }}>
                <div className="encryption-note"><span>🔒</span> {uiText('الرسائل والمكالمات محمية بالتشفير من طرف إلى طرف', language)}</div>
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
                        {!isMine && activeConversation.type === 'group' && <Avatar name={message.sender_name} avatarUrl={message.sender_avatar_url} small onPreview={setLightbox} />}
                        {message.reply_to && (() => {
                          const quoted = messages.find((item) => Number(item.id) === Number(message.reply_to))
                          return <div className="reply-quote"><strong>{quoted?.sender_name || uiText('رسالة سابقة', language)}</strong><span>{quoted?.text || quoted?.file_name || uiText('مرفق', language)}</span></div>
                        })()}
                        {message.is_deleted ? <p className="deleted-message">{uiText(message.text, language)}</p> : message.file_url && <AttachmentMessage message={message} onPreview={setLightbox} />}
                        {!message.is_deleted && message.text && <MessageText text={message.text} />}
                        {(message.pinned || message.starred) && <div className="message-flags">
                          {message.pinned && <span><Pin size={12} /> {language === 'en' ? 'Pinned' : 'مثبتة'}</span>}
                          {message.starred && <span><Bookmark size={12} /> {language === 'en' ? 'Starred' : 'مميزة'}</span>}
                        </div>}
                        <footer>
                          <time>{formatTime(message.created_at, language)}</time>
                          {isMine && <StatusMark status={message.status} />}
                          <button className="message-action" title={uiText('رد', language)} onClick={() => setReply(message)}><Reply size={14} /></button>
                          {!isMine && <button className="message-action" title={uiText('الإبلاغ عن الرسالة', language)} onClick={() => reportMessage(message)}><Flag size={14} /></button>}
                          <button className="message-action" title={uiText('خيارات الرسالة', language)} onClick={(event) => showContextMenu(event, 'message', message)}><MoreVertical size={14} /></button>
                        </footer>
                        {message.reactions?.length > 0 && <div className="reaction-list">
                          {[...new Set(message.reactions.map((reaction) => reaction.emoji))].map((emoji) => {
                            const reactions = message.reactions.filter((reaction) => reaction.emoji === emoji)
                            return <button type="button" key={emoji} onClick={() => reactToMessage(message, emoji)} className={reactions.some((reaction) => Number(reaction.userId ?? reaction.user_id) === Number(user.id)) ? 'reacted' : ''}>{emoji} {reactions.length}</button>
                          })}
                        </div>}
                      </article>
                    </div>
                  )
                })}
                <div ref={messagesEnd} />
              </div>
              {reply && (
                <div className="reply-bar">
                  <div><Reply size={17} /><span><b>{language === 'en' ? 'Replying to' : 'الرد على'}</b><small>{reply.text || reply.file_name || uiText('ملف', language)}</small></span></div>
                  <button className="icon-button" onClick={() => setReply(null)}><X size={18} /></button>
                </div>
              )}
              {callState && <div className="call-banner"><span>{callState} {language === 'en' ? 'is unavailable in this web version' : 'غير مفعلة في نسخة الويب الحالية'}</span><button onClick={() => setCallState('')}><X size={16} /></button></div>}
              <form className="composer" onSubmit={sendText}>
                <button type="button" className="icon-button" title={uiText('إيموجي', language)} onClick={() => setDraft((value) => `${value}😊`)}><Smile /></button>
                <input ref={fileInput} type="file" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt" onChange={(event) => { uploadFile(event.target.files?.[0]); event.target.value = '' }} />
                <button type="button" className="icon-button" title={uiText('مرفقات', language)} onClick={() => fileInput.current?.click()}><Paperclip /></button>
                <input className="message-input" value={draft} onChange={(event) => onDraft(event.target.value)} placeholder={uiText('اكتب رسالة', language)} />
                {draft.trim() ? (
                  <button className="send-button" type="submit" title={uiText('إرسال', language)}><Send size={19} /></button>
                ) : (
                  <button className={`send-button ${isRecording ? 'recording' : ''}`} type="button" title={uiText(isRecording ? 'إيقاف التسجيل' : 'رسالة صوتية', language)} onClick={toggleRecording}><Mic size={19} /></button>
                )}
              </form>
              {isRecording && <div className="recording-strip"><span className="recording-pulse" /> {uiText('جارٍ تسجيل مقطع صوتي', language)} <div className="waveform">{Array.from({ length: 22 }, (_, index) => <i key={index} style={{ height: `${8 + ((index * 17) % 20)}px` }} />)}</div><button type="button" onClick={toggleRecording}><Send size={16} /></button></div>}
            </>
          ) : (
            <WelcomePane onNewChat={() => setShowNewChat(true)} language={language} />
          )}
        </section>
      </main>

      {contextMenu && <div className="context-menu-backdrop" onMouseDown={() => setContextMenu(null)}>
        <div className="context-menu" role="menu" style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
          {contextMenu.type === 'message' ? <>
            <div className="quick-reactions">{['👍', '❤️', '😂', '😮', '😢', '🙏', '＋'].map((emoji) => (
              <button type="button" key={emoji} title={emoji === '＋' ? 'إضافة تفاعل' : emoji} onClick={() => {
                if (emoji === '＋') {
                  const custom = window.prompt(uiText('اكتب رمزًا تعبيريًا للتفاعل:', language))
                  if (custom) reactToMessage(contextMenu.target, custom.trim())
                } else reactToMessage(contextMenu.target, emoji)
                setContextMenu(null)
              }}>{emoji}</button>
            ))}</div>
            <ContextMenuItem icon={Info} label={uiText('معلومات الرسالة', language)} onClick={() => { setMessageDetails(contextMenu.target); setContextMenu(null) }} />
            <ContextMenuItem icon={Reply} label={uiText('رد', language)} onClick={() => { setReply(contextMenu.target); setContextMenu(null) }} />
            {contextMenu.target.text && <ContextMenuItem icon={Copy} label={uiText('نسخ', language)} onClick={() => copyMessage(contextMenu.target)} />}
            <ContextMenuItem icon={Forward} label={uiText('إعادة توجيه', language)} onClick={() => { setForwardingMessage(contextMenu.target); setContextMenu(null) }} />
            <ContextMenuItem icon={Pin} label={uiText(contextMenu.target.pinned ? 'إلغاء التثبيت' : 'تثبيت', language)} onClick={() => { toggleMessageFlag(contextMenu.target, 'pin'); setContextMenu(null) }} />
            <ContextMenuItem icon={Bookmark} label={uiText(contextMenu.target.starred ? 'إزالة النجمة' : 'تمييز بنجمة', language)} onClick={() => { toggleMessageFlag(contextMenu.target, 'star'); setContextMenu(null) }} />
            <ContextMenuItem icon={CheckSquare} label={uiText('تحديد', language)} onClick={() => {
              setSelectionMode(true)
              setSelectedMessageIds((ids) => ids.includes(contextMenu.target.id) ? ids : [...ids, contextMenu.target.id])
              setContextMenu(null)
            }} />
            {contextMenu.target.file_url && <>
              <a className="context-menu-item" href={`${import.meta.env.VITE_API_URL || 'http://localhost:3000'}${contextMenu.target.file_url}`}
                target="_blank" rel="noreferrer" onClick={() => setContextMenu(null)}><ExternalLink size={16} /><span>{uiText('فتح باستخدام', language)}</span></a>
              <a className="context-menu-item" href={`${import.meta.env.VITE_API_URL || 'http://localhost:3000'}${contextMenu.target.file_url}`}
                download={contextMenu.target.file_name || true} onClick={() => setContextMenu(null)}><Download size={16} /><span>{uiText('حفظ باسم…', language)}</span></a>
            </>}
            {!contextMenu.target.is_deleted && String(contextMenu.target.sender_id) !== String(currentUserId) &&
              roleLevel(user.role) >= 3 && canManageRole(user, { id: Number(contextMenu.target.sender_id), role: contextMenu.target.sender_role }) &&
              contextMenu.target.sender_role !== 'founder' &&
              <ContextMenuItem icon={Trash2} label={uiText('حذف الرسالة', language)} danger onClick={() => {
                deleteMessage(contextMenu.target)
                setContextMenu(null)
              }} />}
          </> : contextMenu.type === 'background' ? <>
            <ContextMenuItem icon={CheckSquare} label={uiText('تحديد الرسائل', language)} onClick={() => { setSelectionMode(true); setContextMenu(null) }} />
            <ContextMenuItem icon={X} label={uiText('إغلاق الدردشة', language)} onClick={() => { setSelectedChat(null); setMessages([]); setContextMenu(null) }} />
          </> : <>
            <ContextMenuItem icon={Info} label={uiText('معلومات جهة الاتصال / المجموعة', language)} onClick={() => { showChatInfo(contextMenu.target); setContextMenu(null) }} />
            <ContextMenuItem icon={Search} label={uiText('بحث في المحادثة', language)} onClick={() => { setShowMessageSearch(true); setContextMenu(null) }} />
            <ContextMenuItem icon={CheckSquare} label={uiText('تحديد الرسائل', language)} onClick={() => { setSelectionMode(true); setSelectedMessageIds([]); setContextMenu(null) }} />
            <ContextMenuItem icon={Sun} label={`${uiText('سمة الدردشة', language)} (${contextMenu.target.chat_theme || 'dark'})`} onClick={() => { changeChatTheme(contextMenu.target); setContextMenu(null) }} />
            <ContextMenuItem icon={Bookmark} label={uiText(contextMenu.target.is_favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة', language)} onClick={() => { toggleFavorite(contextMenu.target); setContextMenu(null) }} />
            <ContextMenuItem icon={Download} label={uiText('تصدير الدردشة', language)} onClick={() => exportChat(contextMenu.target)} />
            <ContextMenuItem icon={Trash2} label={uiText('مسح الدردشة من قائمتي', language)} danger onClick={() => { clearChat(contextMenu.target); setContextMenu(null) }} />
            <ContextMenuItem icon={X} label={uiText('حذف الدردشة من قائمتي', language)} danger onClick={() => { leaveChat(contextMenu.target); setContextMenu(null) }} />
          </>}
        </div>
      </div>}
      {chatDetails && <ChatInfoModal details={chatDetails} userId={user.id} language={language} onClose={() => setChatDetails(null)} onPreview={setLightbox} />}
      {messageDetails && <MessageInfoModal message={messageDetails} language={language} onClose={() => setMessageDetails(null)} />}
      {forwardingMessage && <Modal title={uiText('إعادة توجيه', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setForwardingMessage(null)}>
        <div className="modal-list">
          {chats.filter((chat) => Number(chat.id) !== Number(selectedChat?.id)).map((chat) => (
            <button type="button" className="chat-row" key={chat.id} onClick={() => forwardMessage(forwardingMessage, chat.id)}>
              <Avatar name={chatTitle(chat, user)} avatarUrl={chatAvatar(chat)} group={chat.type === 'group'} />
              <div className="chat-row-copy"><strong>{chatTitle(chat, user, language)}</strong><span>{language === 'en' ? 'Forward to this chat' : 'إرسال الرسالة إلى هذه الدردشة'}</span></div>
              <Forward size={17} />
            </button>
          ))}
          {chats.length <= 1 && <p className="modal-hint">{uiText('لا توجد محادثة أخرى لإرسال الرسالة إليها.', language)}</p>}
        </div>
      </Modal>}

      {showNewChat && (
        <Modal title={uiText('محادثة جديدة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => { setShowNewChat(false); setPeople([]); setSearch('') }}>
          <div className="search-box modal-search"><Search size={17} /><input autoFocus value={search} onChange={(event) => searchPeople(event.target.value)} placeholder={uiText('ابحث بالاسم أو البريد', language)} /></div>
          <div className="modal-list">
            {people.map((person) => <button className="chat-row" key={person.id} onClick={() => startDirectChat(person)}><Avatar name={person.name} avatarUrl={person.avatarUrl} onPreview={setLightbox} /><div className="chat-row-copy"><strong>{person.name}</strong><span>{person.email}</span></div><ArrowUpRight size={17} /></button>)}
            {people.length === 0 && <p className="modal-hint">{uiText('اكتب اسمًا أو بريدًا للبحث بين المستخدمين.', language)}</p>}
          </div>
        </Modal>
      )}
      {showGroup && (
        <Modal title={uiText('إنشاء مجموعة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setShowGroup(false)}>
          <form className="group-form" onSubmit={createGroup}>
            <label>{uiText('اسم المجموعة', language)}<input required minLength={2} value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={uiText('مثال: العائلة', language)} /></label>
            <div className="search-box modal-search"><Search size={17} /><input value={search} onChange={(event) => searchPeople(event.target.value)} placeholder={uiText('ابحث عن أعضاء', language)} /></div>
            <div className="modal-list member-list">{people.map((person) => <label className="member-option" key={person.id}><input type="checkbox" checked={selectedMembers.includes(person.id)} onChange={(event) => setSelectedMembers((members) => event.target.checked ? [...members, person.id] : members.filter((id) => id !== person.id))} /><Avatar name={person.name} avatarUrl={person.avatarUrl} small onPreview={setLightbox} /><span>{person.name}</span></label>)}</div>
            <button className="primary-button" type="submit">{language === 'en' ? 'Create group' : 'إنشاء المجموعة'}</button>
          </form>
        </Modal>
      )}
      {showSettings && <ProfileModal user={user} dark={dark} language={language} onPreview={setLightbox} onClose={() => setShowSettings(false)} onSaved={(updated) => {
        setSession(sessionStorage.getItem('accessToken'), updated)
        setUser(updated)
        setDark(updated.theme === 'dark')
        setShowSettings(false)
        notify(uiText('تم حفظ تخصيص حسابك', language))
      }} notify={notify} />}
      {showAdmin && roleLevel(user.role) >= 2 && <AdminModal user={user} language={language} onClose={() => setShowAdmin(false)} notify={notify} onPreview={setLightbox} onDataChanged={refreshCommunityContent} onPlatformBannerChanged={setPlatformBanner} />}
      {lightbox && <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox('')}>
        <button className="lightbox-close" aria-label="إغلاق" onClick={() => setLightbox('')}><X /></button>
        <img src={resolveAssetUrl(lightbox)} alt="الصورة الشخصية" onClick={(event) => event.stopPropagation()} />
      </div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function Avatar({ name, group = false, small = false, online = false, avatarUrl, onPreview }) {
  const imageUrl = resolveAssetUrl(avatarUrl)
  return (
    <div
      className={`avatar ${small ? 'small' : ''} ${group ? 'group-avatar' : ''} ${imageUrl && onPreview ? 'avatar-previewable' : ''}`}
      role={imageUrl && onPreview ? 'button' : undefined}
      tabIndex={imageUrl && onPreview ? 0 : undefined}
      title={imageUrl && onPreview ? 'عرض الصورة' : undefined}
      onClick={imageUrl && onPreview ? (event) => {
        event.stopPropagation()
        onPreview(avatarUrl)
      } : undefined}
      onKeyDown={imageUrl && onPreview ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onPreview(avatarUrl)
        }
      } : undefined}
    >
      {imageUrl ? <img src={imageUrl} alt="" /> : group ? <UsersRound size={small ? 18 : 22} /> : (name?.slice(0, 1) || <UserRound size={18} />)}
      {online && <i />}
    </div>
  )
}

function formatTime(value, language = 'ar') {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'ar-EG', { hour: '2-digit', minute: '2-digit' }).format(date)
}

function AttachmentMessage({ message, onPreview }) {
  const url = resolveAssetUrl(message.file_url)
  if (message.file_type?.startsWith('image/')) return <button type="button" onClick={() => onPreview(message.file_url)} className="image-attachment"><img src={url} alt={message.file_name || 'صورة'} /><span>{message.file_name}</span></button>
  if (message.file_type?.startsWith('audio/')) return <audio controls src={url} className="audio-attachment" />
  if (message.file_type?.startsWith('video/')) return <video controls src={url} className="video-attachment" />
  return <a className="file-attachment" href={url} target="_blank" rel="noreferrer"><FileText size={22} /><span>{message.file_name || 'ملف مرفق'}</span></a>
}

function MessageText({ text }) {
  const match = text.match(/https?:\/\/[^\s<]+/i)
  let link = null
  if (match) {
    try {
      link = new URL(match[0])
    } catch {
      link = null
    }
  }
  return <>
    <p className="message-text">{text}</p>
    {link && <a className="link-preview" href={link.href} target="_blank" rel="noreferrer">
      <ExternalLink size={16} /><span><strong>{link.hostname}</strong><small>{link.href}</small></span>
    </a>}
  </>
}

function ContextMenuItem({ icon: Icon, label, onClick, danger = false }) {
  return <button type="button" className={`context-menu-item ${danger ? 'danger' : ''}`} role="menuitem" onClick={onClick}>
    <Icon size={16} /><span>{label}</span>
  </button>
}

function ChatInfoModal({ details, userId, language, onClose, onPreview }) {
  const contact = details.members.find((member) => Number(member.id) !== Number(userId)) || details.members[0]
  return (
    <Modal title={uiText(details.chat.type === 'group' ? 'معلومات المجموعة' : 'معلومات جهة الاتصال', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={onClose}>
      {details.chat.type !== 'group' && <button type="button" className="chat-info-cover" onClick={() => contact?.coverUrl && onPreview(contact.coverUrl)}>
        {contact?.coverUrl && <img src={resolveAssetUrl(contact.coverUrl)} alt="" />}
      </button>}
      <div className="chat-info-card">
        <Avatar name={details.chat.name || contact?.name} avatarUrl={contact?.avatarUrl} group={details.chat.type === 'group'} onPreview={onPreview} />
        <strong>{details.chat.name || contact?.name || uiText('محادثة', language)}</strong>
        <span>{details.members.length} {uiText('أعضاء', language)}</span>
        {details.chat.type !== 'group' && contact?.about && <p className="contact-profile-bio">{contact.about}</p>}
        {details.chat.type !== 'group' && contact?.location && <span className="contact-profile-location"><MapPin size={13} /> {contact.location}</span>}
      </div>
      <div className="chat-info-members">
        {details.members.map((member) => <div className="chat-info-member" key={member.id}>
          <Avatar name={member.name} avatarUrl={member.avatarUrl} small onPreview={onPreview} />
          <div><strong>{member.name}</strong><small>{member.isOnline ? uiText('متصل الآن', language) : `${uiText('آخر ظهور', language)} ${formatTime(member.lastSeen, language) || uiText('غير متاح', language)}`}</small></div>
          <span>{uiText(ROLE_CHOICES.find((role) => role.role === member.role)?.label || 'عضو', language)}</span>
        </div>)}
      </div>
    </Modal>
  )
}

function MessageInfoModal({ message, language, onClose }) {
  return (
    <Modal title={uiText('معلومات الرسالة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={onClose}>
      <div className="message-info">
        <p><strong>{uiText('المرسل:', language)}</strong> {message.sender_name}</p>
        <p><strong>{uiText('وقت الإرسال:', language)}</strong> {new Date(message.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</p>
        <p><strong>{uiText('حالة القراءة:', language)}</strong> {uiText(message.status === 'seen' ? 'تمت القراءة' : message.status === 'delivered' ? 'تم التسليم' : 'تم الإرسال', language)}</p>
      </div>
    </Modal>
  )
}

function WelcomePane({ onNewChat, language }) {
  return (
    <div className="welcome-pane">
      <div className="welcome-art"><img src="/a_tech_chat_logo.png" alt="A_TECH_CHAT" /></div>
      <h2>{language === 'en' ? 'Welcome to A_TECH_CHAT 🔥' : 'أهلاً بيك يا كبير في A_TECH_CHAT 🔥'}</h2>
      <p>{language === 'en' ? 'Everything you need, all in one place at top speed 🏆' : 'كل اللي محتاجه في مكان واحد وبأعلى سرعة 🏆'}</p>
      <button className="primary-button" onClick={onNewChat}><MessageCircle size={17} /> {uiText('ابدأ محادثة', language)}</button>
      <div className="welcome-encryption">🔒 {uiText('محادثاتك واتصالاتك الشخصية مشفرة من طرف إلى طرف', language)}</div>
      <div className="creator-credit">{uiText('تم الإنشاء بواسطة VEXO', language)}</div>
    </div>
  )
}

function TabSidebar({ tab, onSelectTab, onAction, announcements, events, language }) {
  const content = {
    updates: { title: 'الحالة', copy: 'شارك لحظاتك مع جهات اتصالك.', icon: CircleDot, action: 'إضافة حالة' },
    communities: { title: 'المجتمعات', copy: 'اجمع مجموعاتك في مكان واحد.', icon: UsersRound, action: 'مجتمع جديد' },
    calls: { title: 'المكالمات', copy: 'ابقَ على تواصل صوتيًا ومرئيًا.', icon: Phone, action: 'مكالمة جديدة' },
  }[tab]
  const Icon = content.icon
  return (
    <div className="tab-sidebar-content">
      <div className="tab-sidebar-icon"><Icon size={28} /></div>
      <strong>{uiText(content.title, language)}</strong>
      <p>{uiText(content.copy, language)}</p>
      {tab === 'updates' && <div className="community-feed">
        {announcements.map((item) => <article className="feed-card" key={item.id}><strong>{item.title}</strong><p>{item.body}</p><small>{item.author_name} · {formatTime(item.created_at, language)}</small></article>)}
        {announcements.length === 0 && <p className="modal-hint">{language === 'en' ? 'No new announcements.' : 'لا توجد إعلانات جديدة.'}</p>}
      </div>}
      {tab === 'communities' && <div className="community-feed">
        {events.map((item) => <article className="feed-card" key={item.id}><strong>{item.title}</strong><p>{item.description || (language === 'en' ? 'Community event' : 'فعالية مجتمعية')}</p><small>{item.author_name} · {item.starts_at ? formatTime(item.starts_at, language) : (language === 'en' ? 'Unscheduled' : 'دون موعد محدد')}</small></article>)}
        {events.length === 0 && <p className="modal-hint">{language === 'en' ? 'No events scheduled.' : 'لا توجد فعاليات مجدولة.'}</p>}
      </div>}
      {tab === 'calls' && <button className="chat-row call-history"><Phone size={20} /><span>{language === 'en' ? 'No recent calls' : 'لا توجد مكالمات حديثة'}</span></button>}
      <button className="primary-button" onClick={() => onAction(`${uiText(content.action, language)} — ${language === 'en' ? 'coming soon' : 'قريبًا'}`)}>{uiText(content.action, language)}</button>
      {tab === 'communities' && <button className="text-button" onClick={() => onSelectTab('chats')}>{language === 'en' ? 'Back to chats' : 'العودة إلى الدردشات'}</button>}
    </div>
  )
}

function Modal({ title, onClose, children, dir = 'rtl' }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" dir={dir}>
        <header><h2>{title}</h2><button className="icon-button" onClick={onClose}><X size={19} /></button></header>
        {children}
      </section>
    </div>
  )
}

const ACCENT_CHOICES = ['#128c7e', '#075e54', '#25d366', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#0891b2']

function ProfileModal({ user, dark, language, onClose, onSaved, notify, onPreview }) {
  const [name, setName] = useState(user.name || '')
  const [about, setAbout] = useState(user.about || '')
  const [location, setLocation] = useState(user.location || '')
  const [theme, setTheme] = useState(user.theme || (dark ? 'dark' : 'light'))
  const [accentColor, setAccentColor] = useState(user.accentColor || '#128c7e')
  const [avatarPreview, setAvatarPreview] = useState(user.avatarUrl || '')
  const [coverPreview, setCoverPreview] = useState(user.coverUrl || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [coverFile, setCoverFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const previewUrls = useRef({ avatar: '', cover: '' })
  const dirty = name !== user.name || about !== (user.about || '') ||
    location !== (user.location || '') || theme !== user.theme ||
    accentColor !== (user.accentColor || '#128c7e') || Boolean(avatarFile) || Boolean(coverFile)

  useEffect(() => () => {
    Object.values(previewUrls.current).forEach((url) => {
      if (url) URL.revokeObjectURL(url)
    })
  }, [])

  function chooseImage(kind, event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      notify(language === 'en' ? uiText('اختر صورة صالحة لا يتجاوز حجمها 10 ميجابايت', language) : 'اختر صورة صالحة لا يتجاوز حجمها 10 ميجابايت')
      return
    }
    if (previewUrls.current[kind]) URL.revokeObjectURL(previewUrls.current[kind])
    const previewUrl = URL.createObjectURL(file)
    previewUrls.current[kind] = previewUrl
    if (kind === 'avatar') {
      setAvatarFile(file)
      setAvatarPreview(previewUrl)
    } else {
      setCoverFile(file)
      setCoverPreview(previewUrl)
    }
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!dirty || busy) return
    setBusy(true)
    const form = new FormData()
    form.append('name', name)
    form.append('about', about)
    form.append('location', location)
    form.append('theme', theme)
    form.append('accentColor', accentColor)
    if (avatarFile) form.append('avatar', avatarFile)
    if (coverFile) form.append('cover', coverFile)
    try {
      const { data } = await api.post('/api/users/me/profile', form)
      onSaved(data.user)
    } catch (error) {
      notify(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.patch('/api/users/me/password', passwords)
      setPasswords({ currentPassword: '', newPassword: '' })
      notify(uiText('تم تغيير كلمة المرور', language))
    } catch (error) {
      notify(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(String(user.id))
      notify(uiText('تم نسخ معرّف العضو', language))
    } catch {
      notify(language === 'en' ? 'Could not copy the ID in this browser' : 'تعذر نسخ المعرّف من هذا المتصفح')
    }
  }

  return (
    <div className="modal-backdrop profile-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="profile-modal" dir={language === 'en' ? 'ltr' : 'rtl'} aria-label={uiText('الملف الشخصي', language)}>
        <header className="profile-modal-header">
          <button type="button" className="icon-button profile-close" aria-label={language === 'en' ? 'Close' : 'إغلاق'} onClick={onClose}><X size={20} /></button>
          <h2>{uiText('الملف الشخصي', language)}</h2>
          <button type="submit" form="profile-form" className="primary-button profile-save" disabled={!dirty || busy}>
            {busy ? <span className="spinner" /> : <Save size={16} />}
            {uiText(busy ? 'جارٍ الحفظ…' : 'حفظ', language)}
          </button>
        </header>
        <div className="profile-scroll">
          <form id="profile-form" className="profile-form" onSubmit={saveProfile}>
            <div className="profile-cover">
              {coverPreview && <img className="profile-cover-image" src={resolveAssetUrl(coverPreview)} alt="غلاف الملف الشخصي" />}
              <label className="profile-cover-edit">
                <ImagePlus size={16} /><span>{uiText('تعديل الغلاف', language)}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseImage('cover', event)} />
              </label>
            </div>
            <div className="profile-identity">
              <div className="profile-avatar-wrap">
                <Avatar name={name} avatarUrl={avatarPreview} onPreview={(url) => url && onPreview(url)} />
                <label className="profile-avatar-edit" title={uiText('تعديل الصورة الشخصية', language)}>
                  <Camera size={15} />
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseImage('avatar', event)} />
                </label>
              </div>
              <div className="profile-status-bubble"><CircleDot size={14} /><span>{about.trim() || uiText('أضف نبذة قصيرة عنك', language)}</span></div>
            </div>
            <div className="profile-fields">
              <label className="profile-field">
                <span className="profile-field-label"><UserRound size={17} /> {uiText('الاسم الظاهر', language)}</span>
                <input required minLength={2} maxLength={50} value={name} onChange={(event) => setName(event.target.value)} placeholder={uiText('اسمك', language)} />
              </label>
              <div className="profile-field">
                <span className="profile-field-label"><Hash size={17} /> {uiText('معرّف المستخدم', language)}</span>
                <div className="profile-readonly">
                  <input readOnly value={user.id} dir="ltr" aria-label="معرّف المستخدم" />
                  <button type="button" className="secondary-button" onClick={copyId}><Copy size={15} /> {uiText('نسخ', language)}</button>
                </div>
              </div>
              <div className="profile-field">
                <span className="profile-field-label"><Shield size={17} /> {uiText('الرتبة الحالية', language)}</span>
                <div className="profile-role">
                  <span>{uiText(user.roleLabel || 'عضو', language)}</span>
                  <small>{uiText('المستوى', language)} {user.roleLevel ?? roleLevel(user.role)}{user.roleFrozen ? ` · ${uiText('مجمّدة', language)}` : ''}</small>
                </div>
              </div>
              <label className="profile-field">
                <span className="profile-field-label"><AlignLeft size={17} /> {uiText('الوصف / النبذة', language)}</span>
                <textarea maxLength={160} value={about} onChange={(event) => setAbout(event.target.value)} placeholder={uiText('اكتب نبذة قصيرة عنك', language)} />
                <small className="profile-count">{about.length}/160</small>
              </label>
              <div className="profile-field">
                <span className="profile-field-label"><Mail size={17} /> {uiText('البريد الإلكتروني', language)}</span>
                <div className="profile-readonly profile-email">
                  <input readOnly value={user.email} dir="ltr" aria-label="البريد الإلكتروني" />
                  <span className={user.emailVerified ? 'email-verified' : 'email-unverified'}>
                    <BadgeCheck size={17} /> {uiText(user.emailVerified ? 'موثّق' : 'غير موثّق', language)}
                  </span>
                </div>
              </div>
              <label className="profile-field">
                <span className="profile-field-label"><MapPin size={17} /> {uiText('الموقع أو ملاحظات', language)}</span>
                <input maxLength={120} value={location} onChange={(event) => setLocation(event.target.value)} placeholder={uiText('اختياري', language)} />
              </label>
              <div className="profile-appearance">
                <span className="profile-field-label"><Sun size={17} /> {uiText('المظهر', language)}</span>
                <div className="theme-selector">
                  <button type="button" className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}><Sun size={17} /> {uiText('فاتح', language)}</button>
                  <button type="button" className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><Moon size={17} /> {uiText('داكن', language)}</button>
                </div>
                <div className="settings-label">{uiText('لون الواجهة', language)}</div>
                <div className="color-palette">
                  {ACCENT_CHOICES.map((color) => <button key={color} type="button" aria-label={`اختيار اللون ${color}`} className={accentColor.toLowerCase() === color ? 'selected' : ''} style={{ backgroundColor: color }} onClick={() => setAccentColor(color)} />)}
                  <label className="custom-color" title={uiText('لون مخصص', language)}><input type="color" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} /></label>
                </div>
              </div>
            </div>
          </form>
          <details className="profile-password">
            <summary><LockKeyhole size={16} /> {uiText('تغيير كلمة المرور', language)}</summary>
            <form className="password-form" onSubmit={changePassword}>
              <input required type="password" autoComplete="current-password" minLength={10} placeholder={uiText('كلمة المرور الحالية', language)} value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} />
              <input required type="password" autoComplete="new-password" minLength={10} placeholder={uiText('كلمة المرور الجديدة (10 أحرف على الأقل)', language)} value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} />
              <button className="secondary-button" disabled={busy}>{uiText('تحديث كلمة المرور', language)}</button>
            </form>
          </details>
        </div>
      </section>
    </div>
  )
}

function AdminModal({ user, language, onClose, notify, onPreview, onDataChanged, onPlatformBannerChanged }) {
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [reports, setReports] = useState([])
  const [moderators, setModerators] = useState([])
  const [logs, setLogs] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [events, setEvents] = useState([])
  const [platformBanner, setPlatformBanner] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeSection, setActiveSection] = useState(roleLevel(user.role) >= 3 ? 'users' : 'reports')
  const [announcement, setAnnouncement] = useState({ title: '', body: '' })
  const [eventDraft, setEventDraft] = useState({ title: '', description: '', startsAt: '' })

  useEffect(() => {
    let active = true
    const requests = []
    if (roleLevel(user.role) >= 3) {
      requests.push(api.get('/api/admin/overview').then(({ data }) => ['overview', data]))
      requests.push(api.get('/api/admin/users').then(({ data }) => ['users', data.users || []]))
    }
    if (roleLevel(user.role) >= 2) {
      requests.push(api.get('/api/admin/reports').then(({ data }) => ['reports', data.reports || []]))
      requests.push(api.get('/api/admin/moderators').then(({ data }) => ['moderators', data.moderators || []]))
    }
    if (user.role === 'founder') {
      requests.push(api.get('/api/admin/logs').then(({ data }) => ['logs', data.logs || []]))
      requests.push(api.get('/api/admin/settings').then(({ data }) => ['platformSettings', data.settings || {}]))
    }
    if (roleLevel(user.role) >= 5) {
      requests.push(api.get('/api/announcements').then(({ data }) => ['announcements', data.announcements || []]))
    }
    if (roleLevel(user.role) >= 6) {
      requests.push(api.get('/api/community/events').then(({ data }) => ['events', data.events || []]))
    }
    Promise.all(requests).then((results) => {
      if (!active) return
      results.forEach(([key, data]) => {
        if (key === 'overview') setOverview(data)
        if (key === 'users') setUsers(data)
        if (key === 'reports') setReports(data)
        if (key === 'moderators') setModerators(data)
        if (key === 'logs') setLogs(data)
        if (key === 'platformSettings') setPlatformBanner(data.announcement_banner?.value || '')
        if (key === 'announcements') setAnnouncements(data)
        if (key === 'events') setEvents(data)
      })
    }).catch((error) => {
      if (active) notify(errorText(error))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [notify, user.role])

  async function updateUser(userId, changes) {
    try {
      const { data } = await api.patch(`/api/admin/users/${userId}`, changes)
      setUsers((current) => current.map((user) => user.id === userId ? data.user : user))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function reviewReport(reportId, status) {
    try {
      await api.patch(`/api/admin/reports/${reportId}`, { status })
      setReports((current) => current.map((report) => report.id === reportId ? { ...report, status } : report))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function createAnnouncement(event) {
    event.preventDefault()
    try {
      const { data } = await api.post('/api/announcements', announcement)
      setAnnouncements((current) => [{ ...data, author_name: user.name }, ...current])
      setAnnouncement({ title: '', body: '' })
      onDataChanged()
      notify(uiText('تم نشر الإعلان', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function createEvent(event) {
    event.preventDefault()
    try {
      const { data } = await api.post('/api/community/events', eventDraft)
      setEvents((current) => [{ ...data, author_name: user.name }, ...current])
      setEventDraft({ title: '', description: '', startsAt: '' })
      onDataChanged()
      notify(uiText('تم إنشاء الفعالية', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function savePlatformSettings(event) {
    event.preventDefault()
    try {
      const { data } = await api.patch('/api/admin/settings', { announcementBanner: platformBanner })
      setPlatformBanner(data.announcementBanner)
      onPlatformBannerChanged(data.announcementBanner)
      notify(uiText('تم تحديث إعدادات المنصة', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function deleteCommunityItem(type, item) {
    try {
      const base = type === 'event' ? '/api/community/events' : '/api/announcements'
      await api.delete(`${base}/${item.id}`)
      if (type === 'event') setEvents((current) => current.filter((entry) => entry.id !== item.id))
      else setAnnouncements((current) => current.filter((entry) => entry.id !== item.id))
      onDataChanged()
      notify(uiText('تم حذف العنصر', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function warnModerator(moderator) {
    const reason = window.prompt(`${language === 'en' ? 'Reason for warning' : 'سبب توجيه إنذار إلى'} ${moderator.name}:`)
    if (!reason?.trim()) return
    try {
      await api.post(`/api/admin/users/${moderator.id}/warnings`, { reason: reason.trim() })
      notify(uiText('تم تسجيل الإنذار', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function warnUser(target) {
    const reason = window.prompt(`${language === 'en' ? 'Reason for warning' : 'سبب توجيه إنذار إلى'} ${target.name}:`)
    if (!reason?.trim()) return
    try {
      await api.post(`/api/admin/users/${target.id}/warnings`, { reason: reason.trim() })
      notify(uiText('تم تسجيل الإنذار', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function sendVerificationReminder(target) {
    try {
      await api.post(`/api/admin/users/${target.id}/verification-reminder`)
      notify(uiText('تم إرسال طلب تأكيد البريد؛ لن يُوقف الحساب تلقائيًا، ولا يمكنه تسجيل الدخول قبل التأكيد.', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function permanentlyDeleteUser(target) {
    const confirmation = window.prompt(`${language === 'en' ? 'This deletion cannot be undone. Enter the member email to confirm:' : 'حذف نهائي لا يمكن التراجع عنه. اكتب بريد العضو للتأكيد:'}\n${target.email}`)
    if (confirmation === null) return
    try {
      await api.delete(`/api/admin/users/${target.id}/permanent`, { data: { confirmEmail: confirmation } })
      setUsers((current) => current.filter((entry) => entry.id !== target.id))
      notify(uiText('تم حذف العضو وبياناته نهائيًا', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  const filteredUsers = users.filter((user) => `${user.name} ${user.email}`.toLowerCase().includes(query.toLowerCase()))
  const sections = [
    ...(roleLevel(user.role) >= 3 ? [{ id: 'users', label: 'الأعضاء والصلاحيات' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'reports', label: 'البلاغات' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'moderators', label: 'فريق الإشراف' }] : []),
    ...(roleLevel(user.role) >= 5 ? [{ id: 'announcements', label: 'الإعلانات' }] : []),
    ...(roleLevel(user.role) >= 6 ? [{ id: 'events', label: 'الفعاليات' }] : []),
    ...(user.role === 'founder' ? [{ id: 'logs', label: 'سجل الإدارة' }] : []),
    ...(user.role === 'founder' ? [{ id: 'platform', label: 'إعدادات المنصة' }] : []),
  ]

  return (
    <Modal title={language === 'en' ? 'Admin panel' : 'لوحة الإدارة'} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={onClose}>
      <div className="admin-dashboard">
        <nav className="admin-sections">
          {sections.map((section) => <button key={section.id} className={activeSection === section.id ? 'selected' : ''} onClick={() => setActiveSection(section.id)}>{uiText(section.label, language)}</button>)}
        </nav>
        <div className="admin-content">
          {overview && activeSection === 'users' && <div className="admin-stats">
            <Stat label={uiText('الأعضاء', language)} value={overview.users} />
            <Stat label={uiText('موثقون', language)} value={overview.verifiedUsers} />
            <Stat label={uiText('المحادثات', language)} value={overview.chats} />
            <Stat label={uiText('الرسائل', language)} value={overview.messages} />
          </div>}
          {activeSection === 'users' && <>
            <div className="admin-section-heading"><h3>{uiText('إدارة الأعضاء والرتب', language)}</h3><span>{uiText(user.roleLabel || 'رتبة الإدارة', language)}</span></div>
            <div className="search-box admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={uiText('ابحث عن مستخدم', language)} /></div>
            {loading ? <div className="modal-hint">{uiText('جارٍ تحميل لوحة الإدارة…', language)}</div> : (
              <div className="admin-user-list">
                {filteredUsers.map((adminUser) => {
                  const targetIsManageable = canManageRole(user, adminUser) && adminUser.email.toLowerCase() !== 'abdoflaw01@gmail.com'
                  const options = assignableRoles(user, adminUser)
                  const roleLabel = uiText(ROLE_CHOICES.find((item) => item.role === adminUser.role)?.label || adminUser.role, language)
                  return (
                    <div className={`admin-user ${adminUser.isActive ? '' : 'disabled'}`} key={adminUser.id}>
                      <Avatar name={adminUser.name} avatarUrl={adminUser.avatarUrl} small onPreview={onPreview} />
                      <div className="admin-user-copy">
                        <strong>{adminUser.name} {roleLevel(adminUser.role) > 0 && <Shield size={13} />}</strong>
                        <small>{adminUser.email}</small>
                        <small>{roleLabel} · {uiText(adminUser.emailVerified ? 'بريد مؤكد' : 'غير مؤكد', language)} · {uiText(adminUser.isActive ? 'نشط' : 'موقوف', language)}</small>
                      </div>
                      {targetIsManageable && options.length > 0 && <select aria-label={`رتبة ${adminUser.name}`} value={adminUser.role} onChange={(event) => updateUser(adminUser.id, { role: event.target.value })}>
                        <option value={adminUser.role}>{roleLabel}</option>
                        {options.filter((item) => item.role !== adminUser.role).map((item) => <option key={item.role} value={item.role}>{item.label}</option>)}
                      </select>}
                      {targetIsManageable && <button className="icon-button admin-toggle" title={uiText(adminUser.isActive ? 'إيقاف الحساب' : 'إعادة تفعيل الحساب', language)} onClick={() => updateUser(adminUser.id, { isActive: !adminUser.isActive })}>
                        {adminUser.isActive ? <Ban size={17} /> : <CheckCircle2 size={17} />}
                      </button>}
                      {targetIsManageable && <button className="icon-button admin-toggle" title={uiText('توجيه إنذار', language)} onClick={() => warnUser(adminUser)}><Flag size={16} /></button>}
                      {targetIsManageable && roleLevel(user.role) >= 5 && !adminUser.emailVerified &&
                        <button className="icon-button admin-toggle" title={uiText('إرسال تذكير تأكيد الحساب', language)} onClick={() => sendVerificationReminder(adminUser)}><Send size={16} /></button>}
                      {targetIsManageable && roleLevel(user.role) >= 5 &&
                        <button className="icon-button admin-toggle danger" title={uiText('حذف العضو وبياناته نهائيًا', language)} onClick={() => permanentlyDeleteUser(adminUser)}><Trash2 size={16} /></button>}
                      {targetIsManageable && roleLevel(user.role) >= 4 && roleLevel(adminUser.role) > 0 && <button className={`icon-button admin-toggle ${adminUser.roleFrozen ? 'frozen' : ''}`} title={uiText(adminUser.roleFrozen ? 'إلغاء تجميد الرتبة' : 'تجميد الرتبة', language)} onClick={() => updateUser(adminUser.id, { roleFrozen: !adminUser.roleFrozen })}><LockKeyhole size={16} /></button>}
                      {!targetIsManageable && adminUser.email.toLowerCase() === 'abdoflaw01@gmail.com' && <span className="founder-protected">{uiText('مؤسس محمي', language)}</span>}
                    </div>
                  )
                })}
                {filteredUsers.length === 0 && <div className="modal-hint">{uiText('لا يوجد مستخدمون مطابقون.', language)}</div>}
              </div>
            )}
          </>}
          {activeSection === 'reports' && <section className="admin-data-list">
            <div className="admin-section-heading"><h3>{uiText('بلاغات الأعضاء', language)}</h3><span>{uiText('المفتوح:', language)} {reports.filter((report) => report.status === 'open').length}</span></div>
            {reports.map((report) => <article className="admin-record" key={report.id}>
              <strong>{report.reporter_name} {language === 'en' ? 'reported' : 'أبلغ عن'} {report.target_name}</strong>
              <p>{report.reason}</p><small>{new Date(report.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')} · {uiText(({ open: 'مفتوح', reviewed: 'تمت مراجعته', dismissed: 'مغلق' })[report.status] || report.status, language)}</small>
              {report.status === 'open' && <div className="admin-record-actions">
                <button className="secondary-button" onClick={() => reviewReport(report.id, 'reviewed')}>{uiText('تمت المراجعة', language)}</button>
                <button className="secondary-button" onClick={() => reviewReport(report.id, 'dismissed')}>{uiText('إغلاق البلاغ', language)}</button>
              </div>}
            </article>)}
            {!loading && reports.length === 0 && <p className="modal-hint">{uiText('لا توجد بلاغات مسجلة.', language)}</p>}
          </section>}
          {activeSection === 'moderators' && <section className="admin-data-list">
            <div className="admin-section-heading"><h3>{uiText('متابعة فريق الإشراف', language)}</h3><span>{uiText('بلاغات وإنذارات لكل عضو', language)}</span></div>
            {moderators.map((moderator) => <article className="admin-record moderator-record" key={moderator.id}>
              <div><strong>{moderator.name}</strong><small>{uiText(ROLE_CHOICES.find((item) => item.role === moderator.role)?.label, language)} · {moderator.email}</small></div>
              <span>{uiText('بلاغات:', language)} {moderator.report_count} · {uiText('إنذارات:', language)} {moderator.warning_count}</span>
              {roleLevel(user.role) > roleLevel(moderator.role) && <button className="secondary-button" onClick={() => warnModerator(moderator)}>{uiText('إنذار', language)}</button>}
            </article>)}
            {moderators.length === 0 && <p className="modal-hint">{uiText('لا يوجد أعضاء في فريق الإشراف.', language)}</p>}
          </section>}
          {activeSection === 'announcements' && <section className="admin-data-list">
            <div className="admin-section-heading"><h3>{uiText('إعلانات عامة', language)}</h3><span>{uiText('لرتبة 5 فأعلى', language)}</span></div>
            <form className="admin-create-form" onSubmit={createAnnouncement}>
              <input required minLength={2} maxLength={100} placeholder={uiText('عنوان الإعلان', language)} value={announcement.title} onChange={(event) => setAnnouncement({ ...announcement, title: event.target.value })} />
              <textarea required minLength={2} maxLength={3000} placeholder={uiText('نص الإعلان', language)} value={announcement.body} onChange={(event) => setAnnouncement({ ...announcement, body: event.target.value })} />
              <button className="primary-button">{uiText('نشر الإعلان', language)}</button>
            </form>
            {announcements.map((item) => <article className="admin-record" key={item.id}><strong>{item.title}</strong><p>{item.body}</p><small>{item.author_name} · {new Date(item.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</small>{(user.id === item.created_by || canManageRole(user, { id: item.created_by, role: item.author_role })) && <button className="secondary-button" onClick={() => deleteCommunityItem('announcement', item)}>{uiText('حذف الإعلان', language)}</button>}</article>)}
          </section>}
          {activeSection === 'events' && <section className="admin-data-list">
            <div className="admin-section-heading"><h3><CalendarDays size={18} /> {uiText('فعاليات المجتمع', language)}</h3><span>{uiText('لقائد الساحة فأعلى', language)}</span></div>
            <form className="admin-create-form" onSubmit={createEvent}>
              <input required minLength={2} maxLength={100} placeholder={uiText('اسم الفعالية', language)} value={eventDraft.title} onChange={(event) => setEventDraft({ ...eventDraft, title: event.target.value })} />
              <textarea maxLength={3000} placeholder={uiText('التفاصيل', language)} value={eventDraft.description} onChange={(event) => setEventDraft({ ...eventDraft, description: event.target.value })} />
              <input type="datetime-local" value={eventDraft.startsAt} onChange={(event) => setEventDraft({ ...eventDraft, startsAt: event.target.value })} />
              <button className="primary-button">{uiText('إنشاء فعالية', language)}</button>
            </form>
            {events.map((item) => <article className="admin-record" key={item.id}><strong>{item.title}</strong><p>{item.description}</p><small>{item.author_name} · {item.starts_at ? new Date(item.starts_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG') : uiText('دون موعد محدد', language)}</small>{(user.id === item.created_by || canManageRole(user, { id: item.created_by, role: item.author_role })) && <button className="secondary-button" onClick={() => deleteCommunityItem('event', item)}>{uiText('حذف الفعالية', language)}</button>}</article>)}
          </section>}
          {activeSection === 'logs' && <section className="admin-data-list">
            <div className="admin-section-heading"><h3>{uiText('سجل الإدارة', language)}</h3><span>{uiText('آخر', language)} {logs.length} {uiText('إجراء', language)}</span></div>
            {logs.map((log) => <article className="admin-record admin-log" key={log.id}>
              <strong>{log.action}</strong><p>{log.details}</p><small>{log.actor_email}{log.target_email ? ` ← ${log.target_email}` : ''} · {new Date(log.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</small>
            </article>)}
          </section>}
          {activeSection === 'platform' && <section className="admin-data-list">
            <div className="admin-section-heading"><h3>{uiText('إعدادات المنصة', language)}</h3><span>{uiText('تعديل المؤسس فقط', language)}</span></div>
            <form className="admin-create-form" onSubmit={savePlatformSettings}>
              <label>{uiText('شريط الإعلان العام', language)}<textarea maxLength={300} value={platformBanner} onChange={(event) => setPlatformBanner(event.target.value)} placeholder={uiText('اتركه فارغًا لإخفاء الشريط', language)} /></label>
              <button className="primary-button">{uiText('حفظ الإعدادات', language)}</button>
            </form>
          </section>}
        </div>
      </div>
    </Modal>
  )
}

function Stat({ label, value }) {
  return <div className="admin-stat"><strong>{value}</strong><small>{label}</small></div>
}

export default App
