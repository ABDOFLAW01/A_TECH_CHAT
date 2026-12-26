import { useEffect, useState } from 'react'
import {
  ArrowRight, Ban, CalendarDays, CheckCircle2, Flag, LockKeyhole, Search, Send, Shield, Trash2,
} from 'lucide-react'
import Avatar from '../common/Avatar'
import { api } from '../../services/api'
import { assignableRoles, canManageRole, ROLE_CHOICES, roleLevel, uiText } from '../../constants/i18n'
import { errorText, formatDuration, resolveAssetUrl } from '../../utils/chat'
import { AttachmentMessage, MessageText } from '../chat/MessageContent'

function Stat({ label, value }) {
  return <div className="admin-stat"><strong>{value}</strong><small>{label}</small></div>
}

export default function AdminModal({ user, language, onClose, notify, onPreview, onDataChanged, onPlatformBannerChanged }) {
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [chats, setChats] = useState([])
  const [adminStatuses, setAdminStatuses] = useState([])
  const [adminCalls, setAdminCalls] = useState([])
  const [selectedChat, setSelectedChat] = useState(null)
  const [messages, setMessages] = useState([])
  const [reports, setReports] = useState([])
  const [moderators, setModerators] = useState([])
  const [logs, setLogs] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [events, setEvents] = useState([])
  const [platformBanner, setPlatformBanner] = useState('')
  const [query, setQuery] = useState('')
  const [chatQuery, setChatQuery] = useState('')
  const [messageQuery, setMessageQuery] = useState('')
  const [statusQuery, setStatusQuery] = useState('')
  const [callQuery, setCallQuery] = useState('')
  const [messagesLoading, setMessagesLoading] = useState(false)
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
      requests.push(api.get('/api/admin/chats').then(({ data }) => ['chats', data.chats || []]))
      requests.push(api.get('/api/admin/statuses').then(({ data }) => ['statuses', data.statuses || []]))
      requests.push(api.get('/api/admin/calls').then(({ data }) => ['calls', data.calls || []]))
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
        if (key === 'chats') setChats(data)
        if (key === 'statuses') setAdminStatuses(data)
        if (key === 'calls') setAdminCalls(data)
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

  useEffect(() => {
    if (activeSection !== 'chats' || !selectedChat) return undefined
    let active = true
    const timer = window.setTimeout(() => {
      setMessagesLoading(true)
      api.get(`/api/admin/chats/${selectedChat.id}/messages`, {
        params: { search: messageQuery },
      }).then(({ data }) => {
        if (active) setMessages(data.messages || [])
      }).catch((error) => {
        if (active) notify(errorText(error))
      }).finally(() => {
        if (active) setMessagesLoading(false)
      })
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [activeSection, selectedChat, messageQuery, notify])

  async function searchChats(event) {
    event.preventDefault()
    try {
      const { data } = await api.get('/api/admin/chats', { params: { search: chatQuery } })
      setChats(data.chats || [])
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function deleteAdminMessage(message) {
    if (!window.confirm(uiText('حذف الرسالة من المحادثة للجميع؟', language))) return
    try {
      await api.delete(`/api/admin/messages/${message.id}`)
      setMessages((current) => current.map((item) => String(item.id) === String(message.id)
        ? { ...item, is_deleted: 1, text: 'تم حذف هذه الرسالة', file_url: null, file_name: null, file_type: null }
        : item))
      const { data } = await api.get('/api/admin/chats', { params: { search: chatQuery } })
      setChats(data.chats || [])
      notify(uiText('تم حذف الرسالة من المحادثة', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function deleteAdminStatus(status) {
    if (!window.confirm(uiText('حذف هذه الحالة من المنصة؟', language))) return
    try {
      await api.delete(`/api/admin/statuses/${status.id}`)
      setAdminStatuses((current) => current.filter((entry) => entry.id !== status.id))
      onDataChanged()
      notify(uiText('تم حذف الحالة من لوحة الإدارة', language))
    } catch (error) {
      notify(errorText(error))
    }
  }

  async function updateUser(userId, changes) {
    try {
      const { data } = await api.patch(`/api/admin/users/${userId}`, changes)
      setUsers((current) => current.map((entry) => entry.id === userId ? data.user : entry))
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

  async function warnTarget(target) {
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

  const filteredUsers = users.filter((entry) => `${entry.name} ${entry.email}`.toLowerCase().includes(query.toLowerCase()))
  const filteredAdminStatuses = adminStatuses.filter((status) =>
    `${status.userName} ${status.text}`.toLowerCase().includes(statusQuery.trim().toLowerCase()))
  const filteredAdminCalls = adminCalls.filter((call) =>
    `${call.caller_name} ${call.participants} ${call.chat_name || ''}`.toLowerCase().includes(callQuery.trim().toLowerCase()))
  const sections = [
    ...(roleLevel(user.role) >= 3 ? [{ id: 'users', label: 'الأعضاء والصلاحيات' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'chats', label: 'المحادثات والرسائل' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'statuses', label: 'إشراف الحالات' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'calls', label: 'سجل المكالمات' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'reports', label: 'البلاغات' }] : []),
    ...(roleLevel(user.role) >= 2 ? [{ id: 'moderators', label: 'فريق الإشراف' }] : []),
    ...(roleLevel(user.role) >= 5 ? [{ id: 'announcements', label: 'الإعلانات' }] : []),
    ...(roleLevel(user.role) >= 6 ? [{ id: 'events', label: 'الفعاليات' }] : []),
    ...(user.role === 'founder' ? [{ id: 'logs', label: 'سجل الإدارة' }] : []),
    ...(user.role === 'founder' ? [{ id: 'platform', label: 'إعدادات المنصة' }] : []),
  ]

  return (
    <div className="admin-fullscreen" dir={language === 'en' ? 'ltr' : 'rtl'} role="dialog" aria-modal="true" aria-label={language === 'en' ? 'Admin panel' : 'لوحة الإدارة'}>
      <header className="admin-fullscreen-header">
        <button type="button" className="secondary-button admin-back-button" onClick={onClose}>
          <ArrowRight size={16} /> {language === 'en' ? 'Back to chats' : 'العودة إلى الدردشات'}
        </button>
        <div className="admin-fullscreen-title">
          <Shield size={20} />
          <h2>{language === 'en' ? 'Admin Dashboard' : 'لوحة الإدارة'}</h2>
        </div>
        <span className="admin-role-pill">{uiText(user.roleLabel || 'رتبة الإدارة', language)} · L{roleLevel(user.role)}</span>
      </header>
      <div className="admin-dashboard admin-fullscreen-body">
        <nav className="admin-sections">
          {sections.map((section) => (
            <button key={section.id} type="button" className={activeSection === section.id ? 'selected' : ''} onClick={() => setActiveSection(section.id)}>
              {uiText(section.label, language)}
            </button>
          ))}
        </nav>
        <div className="admin-content">
          {overview && (
            <div className="admin-stats">
              <Stat label={uiText('الأعضاء', language)} value={overview.users} />
              <Stat label={uiText('موثقون', language)} value={overview.verifiedUsers} />
              <Stat label={uiText('المحادثات', language)} value={overview.chats} />
              <Stat label={uiText('الرسائل', language)} value={overview.messages} />
            </div>
          )}
          {activeSection === 'chats' && (
            <section className="admin-chat-review">
              <aside className="admin-chat-directory">
                <form className="search-box admin-search" onSubmit={searchChats}>
                  <Search size={16} />
                  <input
                    value={chatQuery}
                    maxLength={100}
                    onChange={(event) => setChatQuery(event.target.value)}
                    placeholder={uiText('ابحث باسم عضو أو مجموعة', language)}
                  />
                </form>
                <div className="admin-chat-list">
                  {chats.map((chat) => (
                    <button
                      type="button"
                      key={chat.id}
                      className={`admin-chat-entry ${String(selectedChat?.id) === String(chat.id) ? 'selected' : ''}`}
                      onClick={() => { setSelectedChat(chat); setMessageQuery(''); setMessages([]) }}
                    >
                      <strong>{chat.type === 'group' ? chat.name : chat.participants}</strong>
                      <span>{chat.last_message || uiText('لا توجد رسائل', language)}</span>
                      <small>{chat.message_count} {uiText('رسالة', language)} · {chat.member_count} {uiText('أعضاء', language)}</small>
                    </button>
                  ))}
                  {chats.length === 0 && <p className="modal-hint">{uiText('لا توجد محادثات مطابقة.', language)}</p>}
                </div>
              </aside>
              <section className="admin-chat-transcript">
                {selectedChat ? (
                  <>
                    <header className="admin-section-heading">
                      <h3>{selectedChat.type === 'group' ? selectedChat.name : selectedChat.participants}</h3>
                      <span>{selectedChat.message_count} {uiText('رسالة', language)}</span>
                    </header>
                    <div className="search-box admin-search">
                      <Search size={16} />
                      <input
                        value={messageQuery}
                        maxLength={200}
                        onChange={(event) => setMessageQuery(event.target.value)}
                        placeholder={uiText('ابحث داخل الرسائل', language)}
                      />
                    </div>
                    <div className="admin-message-list">
                      {messagesLoading ? <p className="modal-hint">{uiText('جارٍ تحميل الرسائل…', language)}</p> : messages.map((message) => {
                        const sender = { id: Number(message.sender_id), role: message.sender_role }
                        const canDelete = roleLevel(user.role) >= 3 &&
                          message.sender_role !== 'founder' &&
                          canManageRole(user, sender) &&
                          !message.is_deleted
                        return (
                          <article className="admin-message-record" key={message.id}>
                            <header>
                              <strong>{message.sender_name}</strong>
                              <time>{new Date(message.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</time>
                            </header>
                            {message.is_deleted
                              ? <p className="deleted-message">{uiText('تم حذف هذه الرسالة', language)}</p>
                              : <>
                                  {message.file_url && <AttachmentMessage message={message} onPreview={onPreview} />}
                                  {message.text && <MessageText text={message.text} />}
                                </>}
                            {canDelete && (
                              <button type="button" className="secondary-button admin-message-delete" onClick={() => deleteAdminMessage(message)}>
                                <Trash2 size={15} /> {uiText('حذف للجميع', language)}
                              </button>
                            )}
                          </article>
                        )
                      })}
                      {!messagesLoading && selectedChat && messages.length === 0 && (
                        <p className="modal-hint">{uiText('لا توجد رسائل في هذه المحادثة.', language)}</p>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="modal-hint">{uiText('اختر محادثة لمراجعة رسائلها.', language)}</p>
                )}
              </section>
            </section>
          )}
          {activeSection === 'statuses' && (
            <section className="admin-data-list">
              <div className="admin-section-heading">
                <h3>{uiText('مراجعة الحالات النشطة', language)}</h3>
                <span>{filteredAdminStatuses.length} / {adminStatuses.length}</span>
              </div>
              <div className="search-box admin-search">
                <Search size={16} />
                <input
                  value={statusQuery}
                  maxLength={100}
                  onChange={(event) => setStatusQuery(event.target.value)}
                  placeholder={uiText('ابحث باسم العضو أو نص الحالة', language)}
                />
              </div>
              {filteredAdminStatuses.map((status) => {
                const author = { id: Number(status.userId), role: status.userRole }
                const canDelete = roleLevel(user.role) >= 3 &&
                  status.userRole !== 'founder' &&
                  canManageRole(user, author)
                return (
                  <article className="admin-record admin-status-record" key={status.id}>
                    <header className="admin-status-header">
                      <Avatar name={status.userName} avatarUrl={status.userAvatarUrl} small />
                      <div>
                        <strong>{status.userName}</strong>
                        <small>
                          {uiText(ROLE_CHOICES.find((item) => item.role === status.userRole)?.label || status.userRole, language)}
                          {' · '}{new Date(status.createdAt).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}
                        </small>
                      </div>
                      <span className="admin-status-views">{uiText('المشاهدات:', language)} {status.viewsCount}</span>
                    </header>
                    {status.text && <p>{status.text}</p>}
                    {status.mediaUrl && status.mediaType?.startsWith('image/') && (
                      <img className="admin-status-media" src={resolveAssetUrl(status.mediaUrl)} alt={uiText('مرفق الحالة', language)} />
                    )}
                    {status.mediaUrl && status.mediaType?.startsWith('video/') && (
                      <video className="admin-status-media" src={resolveAssetUrl(status.mediaUrl)} controls preload="metadata" />
                    )}
                    <small>{uiText('تنتهي في:', language)} {new Date(status.expiresAt).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</small>
                    {canDelete && (
                      <div className="admin-record-actions">
                        <button type="button" className="secondary-button danger" onClick={() => deleteAdminStatus(status)}>
                          <Trash2 size={14} /> {uiText('حذف الحالة', language)}
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
              {!loading && filteredAdminStatuses.length === 0 && (
                <p className="modal-hint">{uiText(statusQuery ? 'لا توجد حالات مطابقة.' : 'لا توجد حالات نشطة للمراجعة.', language)}</p>
              )}
            </section>
          )}
          {activeSection === 'calls' && (
            <section className="admin-data-list">
              <div className="admin-section-heading">
                <h3>{uiText('سجل المكالمات', language)}</h3>
                <span>{adminCalls.length}</span>
              </div>
              <p className="modal-hint">{uiText('هذا سجل بيانات المكالمات فقط؛ لا يتضمن صوتًا أو فيديو مسجلًا.', language)}</p>
              <div className="search-box admin-search">
                <Search size={16} />
                <input
                  value={callQuery}
                  maxLength={100}
                  onChange={(event) => setCallQuery(event.target.value)}
                  placeholder={uiText('ابحث باسم عضو أو محادثة', language)}
                />
              </div>
              {filteredAdminCalls.map((call) => (
                <article className="admin-record admin-call-record" key={call.id}>
                  <strong>{call.chat_name || call.participants || uiText('محادثة', language)}</strong>
                  <p>
                    {uiText('بدأها:', language)} {call.caller_name}
                    {' · '}{call.type === 'video' ? uiText('مكالمة فيديو', language) : uiText('مكالمة صوتية', language)}
                    {' · '}{uiText(({ ringing: 'جارٍ الاتصال', answered: 'تم الرد', missed: 'لم يتم الرد', declined: 'مرفوضة', ended: 'انتهت' })[call.status] || call.status, language)}
                  </p>
                  <small>
                    {call.participants || '—'} · {new Date(call.started_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}
                    {call.duration_seconds > 0 ? ` · ${formatDuration(call.duration_seconds)}` : ''}
                  </small>
                </article>
              ))}
              {!loading && filteredAdminCalls.length === 0 && (
                <p className="modal-hint">{uiText(callQuery ? 'لا توجد مكالمات مطابقة.' : 'لا توجد مكالمات مسجلة.', language)}</p>
              )}
            </section>
          )}
          {activeSection === 'users' && (
            <>
              <div className="admin-section-heading"><h3>{uiText('إدارة الأعضاء والرتب', language)}</h3><span>{uiText(user.roleLabel || 'رتبة الإدارة', language)}</span></div>
              <div className="search-box admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={uiText('ابحث عن مستخدم', language)} /></div>
              {loading ? <div className="modal-hint">{uiText('جارٍ تحميل لوحة الإدارة…', language)}</div> : (
                <div className="admin-user-list">
                  {filteredUsers.map((adminUser) => {
                    const isFounder = adminUser.role === 'founder'
                    const targetIsManageable = canManageRole(user, adminUser) && !isFounder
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
                        {targetIsManageable && options.length > 0 && (
                          <select aria-label={`رتبة ${adminUser.name}`} value={adminUser.role} onChange={(event) => updateUser(adminUser.id, { role: event.target.value })}>
                            <option value={adminUser.role}>{roleLabel}</option>
                            {options.filter((item) => item.role !== adminUser.role).map((item) => <option key={item.role} value={item.role}>{item.label}</option>)}
                          </select>
                        )}
                        {targetIsManageable && (
                          <button type="button" className="icon-button admin-toggle" title={uiText(adminUser.isActive ? 'إيقاف الحساب' : 'إعادة تفعيل الحساب', language)} onClick={() => updateUser(adminUser.id, { isActive: !adminUser.isActive })}>
                            {adminUser.isActive ? <Ban size={17} /> : <CheckCircle2 size={17} />}
                          </button>
                        )}
                        {targetIsManageable && <button type="button" className="icon-button admin-toggle" title={uiText('توجيه إنذار', language)} onClick={() => warnTarget(adminUser)}><Flag size={16} /></button>}
                        {targetIsManageable && roleLevel(user.role) >= 5 && !adminUser.emailVerified && (
                          <button type="button" className="icon-button admin-toggle" title={uiText('إرسال تذكير تأكيد الحساب', language)} onClick={() => sendVerificationReminder(adminUser)}><Send size={16} /></button>
                        )}
                        {targetIsManageable && roleLevel(user.role) >= 5 && (
                          <button type="button" className="icon-button admin-toggle danger" title={uiText('حذف العضو وبياناته نهائيًا', language)} onClick={() => permanentlyDeleteUser(adminUser)}><Trash2 size={16} /></button>
                        )}
                        {targetIsManageable && roleLevel(user.role) >= 4 && roleLevel(adminUser.role) > 0 && (
                          <button type="button" className={`icon-button admin-toggle ${adminUser.roleFrozen ? 'frozen' : ''}`} title={uiText(adminUser.roleFrozen ? 'إلغاء تجميد الرتبة' : 'تجميد الرتبة', language)} onClick={() => updateUser(adminUser.id, { roleFrozen: !adminUser.roleFrozen })}><LockKeyhole size={16} /></button>
                        )}
                        {isFounder && <span className="founder-protected">{uiText('مؤسس محمي', language)}</span>}
                      </div>
                    )
                  })}
                  {filteredUsers.length === 0 && <div className="modal-hint">{uiText('لا يوجد مستخدمون مطابقون.', language)}</div>}
                </div>
              )}
            </>
          )}
          {activeSection === 'reports' && (
            <section className="admin-data-list">
              <div className="admin-section-heading"><h3>{uiText('بلاغات الأعضاء', language)}</h3><span>{uiText('المفتوح:', language)} {reports.filter((report) => report.status === 'open').length}</span></div>
              {reports.map((report) => (
                <article className="admin-record" key={report.id}>
                  <strong>{report.reporter_name} {language === 'en' ? 'reported' : 'أبلغ عن'} {report.target_name}</strong>
                  <p>{report.reason}</p>
                  <small>{new Date(report.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')} · {uiText(({ open: 'مفتوح', reviewed: 'تمت مراجعته', dismissed: 'مغلق' })[report.status] || report.status, language)}</small>
                  {report.status === 'open' && (
                    <div className="admin-record-actions">
                      <button type="button" className="secondary-button" onClick={() => reviewReport(report.id, 'reviewed')}>{uiText('تمت المراجعة', language)}</button>
                      <button type="button" className="secondary-button" onClick={() => reviewReport(report.id, 'dismissed')}>{uiText('إغلاق البلاغ', language)}</button>
                    </div>
                  )}
                </article>
              ))}
              {!loading && reports.length === 0 && <p className="modal-hint">{uiText('لا توجد بلاغات مسجلة.', language)}</p>}
            </section>
          )}
          {activeSection === 'moderators' && (
            <section className="admin-data-list">
              <div className="admin-section-heading"><h3>{uiText('متابعة فريق الإشراف', language)}</h3><span>{uiText('بلاغات وإنذارات لكل عضو', language)}</span></div>
              {moderators.map((moderator) => (
                <article className="admin-record moderator-record" key={moderator.id}>
                  <div><strong>{moderator.name}</strong><small>{uiText(ROLE_CHOICES.find((item) => item.role === moderator.role)?.label, language)} · {moderator.email}</small></div>
                  <span>{uiText('بلاغات:', language)} {moderator.report_count} · {uiText('إنذارات:', language)} {moderator.warning_count}</span>
                  {roleLevel(user.role) > roleLevel(moderator.role) && <button type="button" className="secondary-button" onClick={() => warnTarget(moderator)}>{uiText('إنذار', language)}</button>}
                </article>
              ))}
              {moderators.length === 0 && <p className="modal-hint">{uiText('لا يوجد أعضاء في فريق الإشراف.', language)}</p>}
            </section>
          )}
          {activeSection === 'announcements' && (
            <section className="admin-data-list">
              <div className="admin-section-heading"><h3>{uiText('إعلانات عامة', language)}</h3><span>{uiText('لرتبة 5 فأعلى', language)}</span></div>
              <form className="admin-create-form" onSubmit={createAnnouncement}>
                <input required minLength={2} maxLength={100} placeholder={uiText('عنوان الإعلان', language)} value={announcement.title} onChange={(event) => setAnnouncement({ ...announcement, title: event.target.value })} />
                <textarea required minLength={2} maxLength={3000} placeholder={uiText('نص الإعلان', language)} value={announcement.body} onChange={(event) => setAnnouncement({ ...announcement, body: event.target.value })} />
                <button type="submit" className="primary-button">{uiText('نشر الإعلان', language)}</button>
              </form>
              {announcements.map((item) => (
                <article className="admin-record" key={item.id}>
                  <strong>{item.title}</strong><p>{item.body}</p>
                  <small>{item.author_name} · {new Date(item.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</small>
                  {(user.id === item.created_by || canManageRole(user, { id: item.created_by, role: item.author_role })) && (
                    <button type="button" className="secondary-button" onClick={() => deleteCommunityItem('announcement', item)}>{uiText('حذف الإعلان', language)}</button>
                  )}
                </article>
              ))}
            </section>
          )}
          {activeSection === 'events' && (
            <section className="admin-data-list">
              <div className="admin-section-heading"><h3><CalendarDays size={18} /> {uiText('فعاليات المجتمع', language)}</h3><span>{uiText('لقائد الساحة فأعلى', language)}</span></div>
              <form className="admin-create-form" onSubmit={createEvent}>
                <input required minLength={2} maxLength={100} placeholder={uiText('اسم الفعالية', language)} value={eventDraft.title} onChange={(event) => setEventDraft({ ...eventDraft, title: event.target.value })} />
                <textarea maxLength={3000} placeholder={uiText('التفاصيل', language)} value={eventDraft.description} onChange={(event) => setEventDraft({ ...eventDraft, description: event.target.value })} />
                <input type="datetime-local" value={eventDraft.startsAt} onChange={(event) => setEventDraft({ ...eventDraft, startsAt: event.target.value })} />
                <button type="submit" className="primary-button">{uiText('إنشاء فعالية', language)}</button>
              </form>
              {events.map((item) => (
                <article className="admin-record" key={item.id}>
                  <strong>{item.title}</strong><p>{item.description}</p>
                  <small>{item.author_name} · {item.starts_at ? new Date(item.starts_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG') : uiText('دون موعد محدد', language)}</small>
                  {(user.id === item.created_by || canManageRole(user, { id: item.created_by, role: item.author_role })) && (
                    <button type="button" className="secondary-button" onClick={() => deleteCommunityItem('event', item)}>{uiText('حذف الفعالية', language)}</button>
                  )}
                </article>
              ))}
            </section>
          )}
          {activeSection === 'logs' && (
            <section className="admin-data-list">
              <div className="admin-section-heading"><h3>{uiText('سجل الإدارة', language)}</h3><span>{uiText('آخر', language)} {logs.length} {uiText('إجراء', language)}</span></div>
              {logs.map((log) => (
                <article className="admin-record admin-log" key={log.id}>
                  <strong>{log.action}</strong><p>{log.details}</p>
                  <small>{log.actor_email}{log.target_email ? ` ← ${log.target_email}` : ''} · {new Date(log.created_at).toLocaleString(language === 'en' ? 'en-US' : 'ar-EG')}</small>
                </article>
              ))}
            </section>
          )}
          {activeSection === 'platform' && (
            <section className="admin-data-list">
              <div className="admin-section-heading"><h3>{uiText('إعدادات المنصة', language)}</h3><span>{uiText('تعديل المؤسس فقط', language)}</span></div>
              <form className="admin-create-form" onSubmit={savePlatformSettings}>
                <label>{uiText('شريط الإعلان العام', language)}<textarea maxLength={300} value={platformBanner} onChange={(event) => setPlatformBanner(event.target.value)} placeholder={uiText('اتركه فارغًا لإخفاء الشريط', language)} /></label>
                <button type="submit" className="primary-button">{uiText('حفظ الإعدادات', language)}</button>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
