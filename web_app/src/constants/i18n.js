import { Bot, BookOpen, CircleDot, GraduationCap, MessageCircle, Phone, Star, UsersRound } from 'lucide-react'

export const TABS = [
  { id: 'chats', label: 'الدردشات', icon: MessageCircle },
  { id: 'updates', label: 'التحديثات', icon: CircleDot },
  { id: 'communities', label: 'المجتمعات', icon: UsersRound },
  { id: 'calls', label: 'المكالمات', icon: Phone },
  { id: 'library', label: 'مكتبة المصادر', icon: BookOpen },
  { id: 'teachers', label: 'أفضل المدرسين', icon: Star },
  { id: 'teacher-space', label: 'الأستاذ', icon: GraduationCap },
  { id: 'tutor', label: 'المعلم الذكي', icon: Bot },
]

export const ACCENT_CHOICES = [
  '#7791f4', '#66c4eb', '#6daff0', '#4b79e8',
  '#8b7cf6', '#a18bfa', '#2f81f7', '#2dd4bf',
]

export const ROLE_CHOICES = [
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

export const LANGUAGE_CODES = [
  'af', 'am', 'ar', 'as', 'az', 'be', 'bg', 'bn', 'bs', 'ca', 'ceb', 'co', 'cs', 'cy',
  'da', 'de', 'dv', 'el', 'en', 'eo', 'es', 'et', 'eu', 'fa', 'fi', 'fj', 'fo', 'fr',
  'fy', 'ga', 'gd', 'gl', 'gn', 'gu', 'ha', 'haw', 'he', 'hi', 'hmn', 'hr', 'ht', 'hu',
  'hy', 'id', 'ig', 'is', 'it', 'ja', 'jv', 'ka', 'kk', 'km', 'kn', 'ko', 'ku', 'ky',
  'la', 'lb', 'lo', 'lt', 'lv', 'mg', 'mi', 'mk', 'ml', 'mn', 'mr', 'ms', 'mt', 'my',
  'ne', 'nl', 'no', 'ny', 'or', 'pa', 'pl', 'ps', 'pt', 'ro', 'ru', 'sd', 'si', 'sk',
  'sl', 'sm', 'sn', 'so', 'sq', 'sr', 'st', 'su', 'sv', 'sw', 'ta', 'te', 'tg', 'th',
  'tl', 'tr', 'tt', 'ug', 'uk', 'ur', 'uz', 'vi', 'xh', 'yi', 'yo', 'zh', 'zh-CN',
  'zh-TW', 'zu',
]

export const ENGLISH_UI_TEXT = {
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
  'الحسابات محمية بكلمة مرور وتأكيد البريد الإلكتروني': 'Accounts are protected by password and email verification',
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
  'المحادثات والرسائل': 'Chats and messages',
  'إشراف الحالات': 'Status moderation',
  'سجل المكالمات': 'Call log',
  'مراجعة الحالات النشطة': 'Review active statuses',
  'ابحث باسم العضو أو نص الحالة': 'Search by member or status text',
  'لا توجد حالات مطابقة.': 'No matching statuses.',
  'لا توجد حالات نشطة للمراجعة.': 'No active statuses to review.',
  'حذف الحالة': 'Delete status',
  'حذف هذه الحالة من المنصة؟': 'Delete this status from the platform?',
  'تم حذف الحالة من لوحة الإدارة': 'Status deleted from the admin panel',
  'المشاهدات:': 'Views:',
  'تنتهي في:': 'Expires:',
  'مرفق الحالة': 'Status attachment',
  'هذا سجل بيانات المكالمات فقط؛ لا يتضمن صوتًا أو فيديو مسجلًا.': 'This is call metadata only; no audio or video is recorded.',
  'ابحث باسم عضو أو محادثة': 'Search by member or chat',
  'لا توجد مكالمات مطابقة.': 'No matching calls.',
  'لا توجد مكالمات مسجلة.': 'No calls recorded.',
  'بدأها:': 'Started by:',
  'جارٍ الاتصال': 'Ringing',
  'تم الرد': 'Answered',
  'لم يتم الرد': 'Missed',
  'مرفوضة': 'Declined',
  'انتهت': 'Ended',
  'فيديو': 'Video',
  'صورة': 'Photo',
  'إرفاق صورة أو فيديو (اختياري)': 'Attach photo or video (optional)',
  'إزالة المرفق': 'Remove attachment',
  'ابحث باسم عضو أو مجموعة': 'Search by member or group',
  'لا توجد رسائل': 'No messages',
  'رسالة': 'messages',
  'ابحث داخل الرسائل': 'Search messages',
  'جارٍ تحميل الرسائل…': 'Loading messages…',
  'لا توجد رسائل في هذه المحادثة.': 'No messages in this chat.',
  'اختر محادثة لمراجعة رسائلها.': 'Select a chat to review its messages.',
  'حذف للجميع': 'Delete for everyone',
  'حذف الرسالة من المحادثة للجميع؟': 'Delete this message for everyone in the chat?',
  'تم حذف الرسالة من المحادثة': 'Message deleted from the chat',
  'حذف هذه الرسالة لدى جميع المشاركين؟': 'Delete this message for everyone in the chat?',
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
  'مفتوح': 'Open',
  'تمت مراجعته': 'Reviewed',
  'مغلق': 'Dismissed',
  'ابدأ محادثة': 'Start chatting',
  'تم الإنشاء بواسطة VEXO (ٵ̷ ل̷ح̷د̷ِٵ̷ د̷ِو)': 'Created by VEXO (ٵ̷ ل̷ح̷د̷ِٵ̷ د̷ِو)',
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

export function uiText(text, language) {
  const hasEnglishTranslation = Object.prototype.hasOwnProperty.call(ENGLISH_UI_TEXT, text)
  const english = ENGLISH_UI_TEXT[text] || text
  if (language === 'ar') return text
  if (language === 'en') {
    if (hasEnglishTranslation) return english
    if (!englishUiTranslationSources.has(english)) {
      englishUiTranslationSources.add(english)
      scheduleUiTranslationNotification()
    }
    return getUiTranslation(language, english) || english
  }
  registerUiSource(english)
  return getUiTranslation(language, english) || english
}

const uiTranslationCache = new Map()
const uiTranslationSources = new Set()
const englishUiTranslationSources = new Set()
const uiTranslationListeners = new Set()
let uiTranslationRevision = 0
let notificationScheduled = false

function notifyUiTranslationListeners() {
  uiTranslationRevision += 1
  uiTranslationListeners.forEach((listener) => listener())
}

function scheduleUiTranslationNotification() {
  if (notificationScheduled) return
  notificationScheduled = true
  queueMicrotask(() => {
    notificationScheduled = false
    notifyUiTranslationListeners()
  })
}

function registerUiSource(text) {
  if (!text || uiTranslationSources.has(text)) return
  uiTranslationSources.add(text)
  scheduleUiTranslationNotification()
}

export function uiTextPair(arabic, english, language) {
  if (language === 'ar') return arabic
  if (language === 'en') return english
  registerUiSource(english)
  return getUiTranslation(language, english) || english
}

export function setUiTranslations(language, translations) {
  const current = uiTranslationCache.get(language) || new Map()
  for (const [source, translated] of Object.entries(translations)) {
    if (typeof translated === 'string' && translated) current.set(source, translated)
  }
  uiTranslationCache.set(language, current)
  notifyUiTranslationListeners()
}

export function getUiTranslation(language, source) {
  return uiTranslationCache.get(language)?.get(source) || null
}

export function getUiTranslationSources(language) {
  return language === 'en' ? [...englishUiTranslationSources] : [...uiTranslationSources]
}

export function subscribeUiTranslations(listener) {
  uiTranslationListeners.add(listener)
  return () => uiTranslationListeners.delete(listener)
}

export function getUiTranslationRevision() {
  return uiTranslationRevision
}

export function normalizeLanguageCode(value) {
  const requested = String(value || '').trim().replace('_', '-')
  const exact = LANGUAGE_CODES.find((code) => code.toLowerCase() === requested.toLowerCase())
  if (exact) return exact
  const requestedBase = requested.split('-')[0].toLowerCase()
  const aliases = { fil: 'tl', iw: 'he', in: 'id', ji: 'yi' }
  const baseLanguage = aliases[requestedBase] || requestedBase
  if (LANGUAGE_CODES.includes(baseLanguage)) return baseLanguage
  return /^[a-z]{2,3}$/.test(baseLanguage) ? baseLanguage : 'ar'
}

export function languageLabel(code) {
  try {
    return new Intl.DisplayNames([code], { type: 'language' }).of(code) || code
  } catch {
    return code
  }
}

export function textDirection(language) {
  return ['ar', 'fa', 'he', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv'].includes(
    String(language || '').split('-')[0].toLowerCase(),
  ) ? 'rtl' : 'ltr'
}

export function roleLevel(role) {
  return ROLE_CHOICES.find((item) => item.role === role)?.level || 0
}

export function canManageRole(actor, target) {
  return actor.id !== target.id && roleLevel(target.role) < roleLevel(actor.role)
}

export function assignableRoles(actor, target) {
  const maximum = actor.role === 'founder' ? 7
    : actor.role === 'founder_assistant' ? 6
      : actor.role === 'administrative_assistant' ? 4
        : actor.role === 'head_of_moderation' ? 2 : -1
  return ROLE_CHOICES.filter(({ role, level }) =>
    role !== 'founder' && level <= maximum &&
    roleLevel(target.role) < roleLevel(actor.role),
  )
}
