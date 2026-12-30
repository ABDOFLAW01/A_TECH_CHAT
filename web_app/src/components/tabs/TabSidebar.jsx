import { useState } from 'react'
import {
  BookOpen, Bot, CircleDot, Eye, GraduationCap, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing,
  Plus, Star, Trash2, UsersRound, Video, X,
} from 'lucide-react'
import Avatar from '../common/Avatar'
import Modal from '../common/Modal'
import { api } from '../../services/api'
import { uiText, uiTextPair, textDirection } from '../../constants/i18n'
import { chatTitle, errorText, formatDuration, formatTime, resolveAssetUrl } from '../../utils/chat'

const STATUS_COLORS = ['#075e54', '#128c7e', '#1d4ed8', '#6d28d9', '#be123c', '#0f172a']

export default function TabSidebar({
  tab,
  user,
  chats,
  announcements,
  events,
  statuses,
  communities,
  calls,
  language,
  onSelectTab,
  onOpenChat,
  onStartCall,
  onRefreshStatuses,
  onRefreshCommunities,
  onNotify,
}) {
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [viewingStatus, setViewingStatus] = useState(null)
  const [statusText, setStatusText] = useState('')
  const [statusColor, setStatusColor] = useState(STATUS_COLORS[0])
  const [statusMedia, setStatusMedia] = useState(null)
  const [showCommunityModal, setShowCommunityModal] = useState(false)
  const [communityName, setCommunityName] = useState('')
  const [communityDesc, setCommunityDesc] = useState('')
  const [communityDetails, setCommunityDetails] = useState(null)
  const [newGroupInCommunity, setNewGroupInCommunity] = useState('')
  const [showCallModal, setShowCallModal] = useState(false)
  const [busy, setBusy] = useState(false)

  async function publishStatus(event) {
    event.preventDefault()
    if (!statusText.trim() && !statusMedia) return
    setBusy(true)
    try {
      const form = new FormData()
      form.append('text', statusText.trim())
      form.append('backgroundColor', statusColor)
      if (statusMedia) form.append('media', statusMedia)
      await api.post('/api/statuses', form)
      setStatusText('')
      setStatusMedia(null)
      setShowStatusModal(false)
      await onRefreshStatuses()
      onNotify(uiTextPair('تم نشر الحالة لمدة 24 ساعة', 'Status published for 24h', language))
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    } finally {
      setBusy(false)
    }
  }

  async function openStatus(status) {
    setViewingStatus(status)
    try {
      await api.post(`/api/statuses/${status.id}/view`)
      onRefreshStatuses()
    } catch {
      // non-fatal
    }
  }

  async function deleteStatus(status) {
    try {
      await api.delete(`/api/statuses/${status.id}`)
      setViewingStatus(null)
      await onRefreshStatuses()
      onNotify(uiTextPair('تم حذف الحالة', 'Status deleted', language))
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    }
  }

  async function createCommunity(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.post('/api/communities', { name: communityName.trim(), description: communityDesc.trim() })
      setCommunityName('')
      setCommunityDesc('')
      setShowCommunityModal(false)
      await onRefreshCommunities()
      onNotify(uiTextPair('تم إنشاء المجتمع', 'Community created', language))
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    } finally {
      setBusy(false)
    }
  }

  async function openCommunity(community) {
    try {
      const { data } = await api.get(`/api/communities/${community.id}`)
      setCommunityDetails({ ...data, isMember: community.isMember, myRole: community.myRole })
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    }
  }

  async function joinCommunity(communityId) {
    try {
      await api.post(`/api/communities/${communityId}/join`)
      await onRefreshCommunities()
      const { data } = await api.get(`/api/communities/${communityId}`)
      setCommunityDetails({ ...data, isMember: true, myRole: 'member' })
      onNotify(uiTextPair('تم الانضمام للمجتمع', 'Joined community', language))
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    }
  }

  async function quickJoinTeacherRoom(communityId) {
    try {
      await api.post(`/api/communities/${communityId}/join`)
      await onRefreshCommunities()
      onNotify(uiTextPair('تم الانضمام لغرفة المدرس؛ ستجدها أيضًا في صفحة الأستاذ.', 'Joined the teacher room; it is also available on the Teacher page.', language))
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    }
  }

  async function addGroupToCommunity(event) {
    event.preventDefault()
    if (!communityDetails || !newGroupInCommunity.trim()) return
    try {
      await api.post(`/api/communities/${communityDetails.community.id}/chats`, {
        name: newGroupInCommunity.trim(),
      })
      setNewGroupInCommunity('')
      const { data } = await api.get(`/api/communities/${communityDetails.community.id}`)
      setCommunityDetails((prev) => ({ ...prev, ...data }))
      onRefreshCommunities()
      onNotify(uiTextPair('تمت إضافة المجموعة للمجتمع', 'Group added to community', language))
    } catch (error) {
      onNotify(uiText(errorText(error), language))
    }
  }

  const headerConfig = {
    updates: { title: 'الحالة', copy: 'شارك لحظاتك مع جهات اتصالك.', icon: CircleDot, action: 'إضافة حالة' },
    communities: { title: 'المجتمعات', copy: 'اجمع مجموعاتك في مكان واحد.', icon: UsersRound, action: 'مجتمع جديد' },
    calls: { title: 'المكالمات', copy: 'ابقَ على تواصل صوتيًا ومرئيًا.', icon: Phone, action: 'مكالمة جديدة' },
    library: { title: 'مكتبة المصادر', copy: 'مصادر مرتبة حسب مرحلتك ومادتك.', icon: BookOpen },
    teachers: { title: 'أفضل المدرسين', copy: 'اكتشف المدرسين حسب المادة والمرحلة والمسار.', icon: Star },
    'teacher-space': { title: 'الأستاذ', copy: 'نصائح ومحاضرات بإشراف الإدارة.', icon: GraduationCap },
    tutor: { title: 'المعلم الذكي', copy: 'تعلّم من مصادر مرحلتك المعتمدة.', icon: Bot },
  }[tab]
  const HeaderIcon = headerConfig.icon

  return (
    <div className="tab-sidebar-content tab-sidebar-full">
      <div className="tab-sidebar-hero">
        <div className="tab-sidebar-icon"><HeaderIcon size={24} /></div>
        <div>
          <strong>{uiText(headerConfig.title, language)}</strong>
          <p>{uiText(headerConfig.copy, language)}</p>
        </div>
      </div>

      {headerConfig.action && <button
        type="button"
        className="primary-button tab-primary-action"
        onClick={() => {
          if (tab === 'updates') setShowStatusModal(true)
          if (tab === 'communities') setShowCommunityModal(true)
          if (tab === 'calls') setShowCallModal(true)
        }}
      >
        <Plus size={16} /> {uiText(headerConfig.action, language)}
      </button>}

      {tab === 'updates' && (
        <div className="community-feed">
          <div className="feed-section-title">{uiTextPair('الحالات الحديثة (24 ساعة)', 'Recent statuses (24h)', language)}</div>
          {statuses.map((status) => (
            <button type="button" className="status-row" key={status.id} onClick={() => openStatus(status)}>
              <div className={`status-ring ${status.viewedByMe ? 'viewed' : ''}`}>
                <Avatar name={status.userName} avatarUrl={status.userAvatarUrl} small />
              </div>
              <div className="status-row-copy">
                <strong>{status.userName}{status.userId === user.id ? (uiTextPair(' (أنت)', ' (You)', language)) : ''}</strong>
                <small>{status.text || (status.mediaType?.startsWith('video/') ? (uiTextPair('حالة فيديو', 'Video status', language)) : (uiTextPair('حالة صورة', 'Photo status', language)))} · {formatTime(status.createdAt, language)}</small>
              </div>
              <span className="status-views-pill"><Eye size={12} /> {status.viewsCount}</span>
            </button>
          ))}
          {statuses.length === 0 && (
            <p className="modal-hint">{uiTextPair('لا توجد حالات نشطة حالياً.', 'No active statuses yet.', language)}</p>
          )}
          <div className="feed-section-title">{uiTextPair('الإعلانات العامة', 'Announcements', language)}</div>
          {announcements.map((item) => (
            <article className="feed-card" key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
              <small>{item.author_name} · {formatTime(item.created_at, language)}</small>
            </article>
          ))}
          {announcements.length === 0 && (
            <p className="modal-hint">{uiTextPair('لا توجد إعلانات جديدة.', 'No new announcements.', language)}</p>
          )}
        </div>
      )}

      {tab === 'communities' && (
        <div className="community-feed">
          <div className="feed-section-title">{uiTextPair('المجتمعات المتاحة', 'Communities', language)}</div>
          {communities.map((community) => (
            <article className="feed-card community-feed-card" key={community.id}>
              <button type="button" className="community-summary-button" onClick={() => openCommunity(community)}>
                <strong>{community.name}</strong>
                <p>{community.description || (uiTextPair('مساحة مجتمعية', 'Community space', language))}</p>
                <small>{community.memberCount} {uiTextPair('أعضاء', 'members', language)} · {community.chatCount} {uiTextPair('مجموعات', 'groups', language)}</small>
              </button>
              {community.type === 'teacher_room' && !community.isMember && (
                <button type="button" className="secondary-button" onClick={() => quickJoinTeacherRoom(community.id)}>
                  {uiTextPair('انضمام سريع', 'Join room', language)}
                </button>
              )}
            </article>
          ))}
          {communities.length === 0 && (
            <p className="modal-hint">{uiTextPair('لا توجد مجتمعات بعد. أنشئ أول مجتمع!', 'No communities yet. Create the first one!', language)}</p>
          )}
          <div className="feed-section-title">{uiTextPair('الفعاليات', 'Events', language)}</div>
          {events.map((item) => (
            <article className="feed-card" key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.description || (uiTextPair('فعالية مجتمعية', 'Community event', language))}</p>
              <small>{item.author_name} · {item.starts_at ? formatTime(item.starts_at, language) : uiText('دون موعد محدد', language)}</small>
            </article>
          ))}
          <button type="button" className="text-button" onClick={() => onSelectTab('chats')}>
            {uiTextPair('العودة إلى الدردشات', 'Back to chats', language)}
          </button>
        </div>
      )}

      {tab === 'calls' && (
        <div className="community-feed">
          <div className="feed-section-title">{uiTextPair('سجل المكالمات', 'Call history', language)}</div>
          {calls.map((call) => {
            const missed = call.status === 'missed' || call.status === 'declined'
            const CallDirIcon = missed ? PhoneMissed : call.direction === 'outgoing' ? PhoneOutgoing : PhoneIncoming
            return (
              <div className="status-row call-log-row" key={call.id}>
                <Avatar name={call.chatName} avatarUrl={call.peerAvatarUrl} small />
                <div className="status-row-copy">
                  <strong className={missed ? 'call-missed' : ''}>{call.chatName}</strong>
                  <small>
                    <CallDirIcon size={12} /> {call.type === 'video' ? (uiTextPair('فيديو', 'Video', language)) : (uiTextPair('صوتية', 'Audio', language))} · {formatTime(call.startedAt, language)}
                    {call.durationSeconds > 0 ? ` · ${formatDuration(call.durationSeconds)}` : ''}
                  </small>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  title={call.type === 'video' ? uiText('مكالمة فيديو', language) : uiText('مكالمة صوتية', language)}
                  onClick={() => onStartCall({
                    id: call.chatId,
                    name: call.chatName,
                    type: call.chatType,
                    peerAvatarUrl: call.peerAvatarUrl,
                  }, call.type)}
                >
                  {call.type === 'video' ? <Video size={17} /> : <Phone size={17} />}
                </button>
              </div>
            )
          })}
          {calls.length === 0 && (
            <p className="modal-hint">{uiTextPair('لا توجد مكالمات حديثة', 'No recent calls', language)}</p>
          )}
        </div>
      )}

      {showStatusModal && (
        <Modal title={uiText('إضافة حالة', language)} dir={textDirection(language)} onClose={() => setShowStatusModal(false)}>
          <form className="group-form" onSubmit={publishStatus}>
            <div className="status-preview" style={{ backgroundColor: statusColor }}>
              <textarea
                maxLength={500}
                value={statusText}
                onChange={(event) => setStatusText(event.target.value)}
                placeholder={uiTextPair('اكتب حالتك…', 'Share an update…', language)}
              />
            </div>
            <div className="color-palette">
              {STATUS_COLORS.map((color) => (
                <button
                  type="button"
                  key={color}
                  className={statusColor === color ? 'selected' : ''}
                  style={{ backgroundColor: color }}
                  onClick={() => setStatusColor(color)}
                />
              ))}
            </div>
            <div className="status-media-picker">
              <label className="secondary-button file-pick-button">
                <span className="status-media-name" title={statusMedia?.name || undefined}>
                  {statusMedia
                    ? `${statusMedia.type.startsWith('video/') ? uiText('فيديو', language) : uiText('صورة', language)} · ${statusMedia.name}`
                    : uiText('إرفاق صورة أو فيديو (اختياري)', language)}
                </span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  hidden
                  onChange={(event) => {
                    setStatusMedia(event.target.files?.[0] || null)
                    event.target.value = ''
                  }}
                />
              </label>
              {statusMedia && (
                <button
                  type="button"
                  className="icon-button status-media-remove"
                  aria-label={uiText('إزالة المرفق', language)}
                  title={uiText('إزالة المرفق', language)}
                  onClick={() => setStatusMedia(null)}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <button type="submit" className="primary-button" disabled={busy || (!statusText.trim() && !statusMedia)}>
              {uiTextPair('نشر الحالة', 'Publish status', language)}
            </button>
          </form>
        </Modal>
      )}

      {viewingStatus && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setViewingStatus(null)}>
          <section className="status-viewer" style={{ backgroundColor: viewingStatus.backgroundColor }} dir={textDirection(language)}>
            <header className="status-viewer-header">
              <Avatar name={viewingStatus.userName} avatarUrl={viewingStatus.userAvatarUrl} small />
              <div>
                <strong>{viewingStatus.userName}</strong>
                <small>{formatTime(viewingStatus.createdAt, language)} · <Eye size={11} /> {viewingStatus.viewsCount}</small>
              </div>
              {viewingStatus.userId === user.id && (
                <button type="button" className="icon-button" onClick={() => deleteStatus(viewingStatus)}><Trash2 size={18} /></button>
              )}
              <button type="button" className="icon-button" onClick={() => setViewingStatus(null)}><X size={20} /></button>
            </header>
            <div className="status-viewer-body">
              {viewingStatus.mediaUrl && viewingStatus.mediaType?.startsWith('image/') && (
                <img src={resolveAssetUrl(viewingStatus.mediaUrl)} alt="" />
              )}
              {viewingStatus.mediaUrl && viewingStatus.mediaType?.startsWith('video/') && (
                <video src={resolveAssetUrl(viewingStatus.mediaUrl)} controls autoPlay />
              )}
              {viewingStatus.text && <p>{viewingStatus.text}</p>}
            </div>
          </section>
        </div>
      )}

      {showCommunityModal && (
        <Modal title={uiText('مجتمع جديد', language)} dir={textDirection(language)} onClose={() => setShowCommunityModal(false)}>
          <form className="group-form" onSubmit={createCommunity}>
            <label>
              {uiTextPair('اسم المجتمع', 'Community name', language)}
              <input required minLength={2} maxLength={80} value={communityName} onChange={(event) => setCommunityName(event.target.value)} />
            </label>
            <label>
              {uiTextPair('الوصف', 'Description', language)}
              <textarea maxLength={500} value={communityDesc} onChange={(event) => setCommunityDesc(event.target.value)} />
            </label>
            <button type="submit" className="primary-button" disabled={busy}>
              {uiTextPair('إنشاء المجتمع', 'Create community', language)}
            </button>
          </form>
        </Modal>
      )}

      {communityDetails && (
        <Modal title={communityDetails.community.name} dir={textDirection(language)} onClose={() => setCommunityDetails(null)}>
          <p className="modal-hint">{communityDetails.community.description || (uiTextPair('بدون وصف.', 'No description.', language))}</p>
          {!communityDetails.isMember && (
            <button type="button" className="primary-button" onClick={() => joinCommunity(communityDetails.community.id)}>
              {uiTextPair('انضمام للمجتمع', 'Join community', language)}
            </button>
          )}
          <div className="feed-section-title">{uiTextPair('مجموعات المجتمع', 'Groups', language)}</div>
          <div className="modal-list">
            {communityDetails.chats.map((chat) => (
              <button
                type="button"
                className="chat-row"
                key={chat.id}
                onClick={() => { setCommunityDetails(null); onOpenChat(chat) }}
              >
                <Avatar name={chat.name} group small />
                <div className="chat-row-copy">
                  <strong>{chat.name}</strong>
                  <span>{chat.member_count} {uiTextPair('أعضاء', 'members', language)}</span>
                </div>
              </button>
            ))}
            {communityDetails.chats.length === 0 && (
              <p className="modal-hint">{uiTextPair('لا توجد مجموعات مضافة بعد.', 'No linked groups yet.', language)}</p>
            )}
          </div>
          {communityDetails.myRole === 'admin' && (
            <form className="community-add-group" onSubmit={addGroupToCommunity}>
              <input
                required
                minLength={2}
                maxLength={80}
                value={newGroupInCommunity}
                onChange={(event) => setNewGroupInCommunity(event.target.value)}
                placeholder={uiTextPair('اسم مجموعة جديدة داخل المجتمع…', 'New group name…', language)}
              />
              <button type="submit" className="secondary-button"><Plus size={15} /></button>
            </form>
          )}
        </Modal>
      )}

      {showCallModal && (
        <Modal title={uiText('مكالمة جديدة', language)} dir={textDirection(language)} onClose={() => setShowCallModal(false)}>
          <div className="modal-list">
            {chats.map((chat) => (
              <div className="status-row call-log-row" key={chat.id}>
                <Avatar name={chatTitle(chat, user, language)} avatarUrl={chat.type === 'direct' ? chat.peer_avatar : null} group={chat.type === 'group'} small />
                <div className="status-row-copy"><strong>{chatTitle(chat, user, language)}</strong></div>
                <button type="button" className="icon-button" onClick={() => { setShowCallModal(false); onStartCall(chat, 'audio') }}><Phone size={17} /></button>
                <button type="button" className="icon-button" onClick={() => { setShowCallModal(false); onStartCall(chat, 'video') }}><Video size={17} /></button>
              </div>
            ))}
            {chats.length === 0 && <p className="modal-hint">{uiTextPair('ابدأ محادثة أولاً لتتمكن من الاتصال.', 'Start a chat first to place a call.', language)}</p>}
          </div>
        </Modal>
      )}
    </div>
  )
}
