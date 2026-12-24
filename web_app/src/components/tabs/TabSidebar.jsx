import { useState } from 'react'
import {
  CircleDot, Eye, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing,
  Plus, Trash2, UsersRound, Video, X,
} from 'lucide-react'
import Avatar from '../common/Avatar'
import Modal from '../common/Modal'
import { api } from '../../services/api'
import { uiText } from '../../constants/i18n'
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
      onNotify(language === 'en' ? 'Status published for 24h' : 'تم نشر الحالة لمدة 24 ساعة')
    } catch (error) {
      onNotify(errorText(error))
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
      onNotify(language === 'en' ? 'Status deleted' : 'تم حذف الحالة')
    } catch (error) {
      onNotify(errorText(error))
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
      onNotify(language === 'en' ? 'Community created' : 'تم إنشاء المجتمع')
    } catch (error) {
      onNotify(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  async function openCommunity(community) {
    try {
      const { data } = await api.get(`/api/communities/${community.id}`)
      setCommunityDetails({ ...data, isMember: community.isMember, myRole: community.myRole })
    } catch (error) {
      onNotify(errorText(error))
    }
  }

  async function joinCommunity(communityId) {
    try {
      await api.post(`/api/communities/${communityId}/join`)
      await onRefreshCommunities()
      const { data } = await api.get(`/api/communities/${communityId}`)
      setCommunityDetails({ ...data, isMember: true, myRole: 'member' })
      onNotify(language === 'en' ? 'Joined community' : 'تم الانضمام للمجتمع')
    } catch (error) {
      onNotify(errorText(error))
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
      onNotify(language === 'en' ? 'Group added to community' : 'تمت إضافة المجموعة للمجتمع')
    } catch (error) {
      onNotify(errorText(error))
    }
  }

  const headerConfig = {
    updates: { title: 'الحالة', copy: 'شارك لحظاتك مع جهات اتصالك.', icon: CircleDot, action: 'إضافة حالة' },
    communities: { title: 'المجتمعات', copy: 'اجمع مجموعاتك في مكان واحد.', icon: UsersRound, action: 'مجتمع جديد' },
    calls: { title: 'المكالمات', copy: 'ابقَ على تواصل صوتيًا ومرئيًا.', icon: Phone, action: 'مكالمة جديدة' },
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

      <button
        type="button"
        className="primary-button tab-primary-action"
        onClick={() => {
          if (tab === 'updates') setShowStatusModal(true)
          if (tab === 'communities') setShowCommunityModal(true)
          if (tab === 'calls') setShowCallModal(true)
        }}
      >
        <Plus size={16} /> {uiText(headerConfig.action, language)}
      </button>

      {tab === 'updates' && (
        <div className="community-feed">
          <div className="feed-section-title">{language === 'en' ? 'Recent statuses (24h)' : 'الحالات الحديثة (24 ساعة)'}</div>
          {statuses.map((status) => (
            <button type="button" className="status-row" key={status.id} onClick={() => openStatus(status)}>
              <div className={`status-ring ${status.viewedByMe ? 'viewed' : ''}`}>
                <Avatar name={status.userName} avatarUrl={status.userAvatarUrl} small />
              </div>
              <div className="status-row-copy">
                <strong>{status.userName}{status.userId === user.id ? (language === 'en' ? ' (You)' : ' (أنت)') : ''}</strong>
                <small>{status.text || (status.mediaType?.startsWith('video/') ? (language === 'en' ? 'Video status' : 'حالة فيديو') : (language === 'en' ? 'Photo status' : 'حالة صورة'))} · {formatTime(status.createdAt, language)}</small>
              </div>
              <span className="status-views-pill"><Eye size={12} /> {status.viewsCount}</span>
            </button>
          ))}
          {statuses.length === 0 && (
            <p className="modal-hint">{language === 'en' ? 'No active statuses yet.' : 'لا توجد حالات نشطة حالياً.'}</p>
          )}
          <div className="feed-section-title">{language === 'en' ? 'Announcements' : 'الإعلانات العامة'}</div>
          {announcements.map((item) => (
            <article className="feed-card" key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
              <small>{item.author_name} · {formatTime(item.created_at, language)}</small>
            </article>
          ))}
          {announcements.length === 0 && (
            <p className="modal-hint">{language === 'en' ? 'No new announcements.' : 'لا توجد إعلانات جديدة.'}</p>
          )}
        </div>
      )}

      {tab === 'communities' && (
        <div className="community-feed">
          <div className="feed-section-title">{language === 'en' ? 'Communities' : 'المجتمعات المتاحة'}</div>
          {communities.map((community) => (
            <button type="button" className="feed-card feed-card-button" key={community.id} onClick={() => openCommunity(community)}>
              <strong>{community.name}</strong>
              <p>{community.description || (language === 'en' ? 'Community space' : 'مساحة مجتمعية')}</p>
              <small>{community.memberCount} {language === 'en' ? 'members' : 'أعضاء'} · {community.chatCount} {language === 'en' ? 'groups' : 'مجموعات'}</small>
            </button>
          ))}
          {communities.length === 0 && (
            <p className="modal-hint">{language === 'en' ? 'No communities yet. Create the first one!' : 'لا توجد مجتمعات بعد. أنشئ أول مجتمع!'}</p>
          )}
          <div className="feed-section-title">{language === 'en' ? 'Events' : 'الفعاليات'}</div>
          {events.map((item) => (
            <article className="feed-card" key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.description || (language === 'en' ? 'Community event' : 'فعالية مجتمعية')}</p>
              <small>{item.author_name} · {item.starts_at ? formatTime(item.starts_at, language) : uiText('دون موعد محدد', language)}</small>
            </article>
          ))}
          <button type="button" className="text-button" onClick={() => onSelectTab('chats')}>
            {language === 'en' ? 'Back to chats' : 'العودة إلى الدردشات'}
          </button>
        </div>
      )}

      {tab === 'calls' && (
        <div className="community-feed">
          <div className="feed-section-title">{language === 'en' ? 'Call history' : 'سجل المكالمات'}</div>
          {calls.map((call) => {
            const missed = call.status === 'missed' || call.status === 'declined'
            const CallDirIcon = missed ? PhoneMissed : call.direction === 'outgoing' ? PhoneOutgoing : PhoneIncoming
            return (
              <div className="status-row call-log-row" key={call.id}>
                <Avatar name={call.chatName} avatarUrl={call.peerAvatarUrl} small />
                <div className="status-row-copy">
                  <strong className={missed ? 'call-missed' : ''}>{call.chatName}</strong>
                  <small>
                    <CallDirIcon size={12} /> {call.type === 'video' ? (language === 'en' ? 'Video' : 'فيديو') : (language === 'en' ? 'Audio' : 'صوتية')} · {formatTime(call.startedAt, language)}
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
            <p className="modal-hint">{language === 'en' ? 'No recent calls' : 'لا توجد مكالمات حديثة'}</p>
          )}
        </div>
      )}

      {showStatusModal && (
        <Modal title={uiText('إضافة حالة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setShowStatusModal(false)}>
          <form className="group-form" onSubmit={publishStatus}>
            <div className="status-preview" style={{ backgroundColor: statusColor }}>
              <textarea
                maxLength={500}
                value={statusText}
                onChange={(event) => setStatusText(event.target.value)}
                placeholder={language === 'en' ? 'Share an update…' : 'اكتب حالتك…'}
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
              {language === 'en' ? 'Publish status' : 'نشر الحالة'}
            </button>
          </form>
        </Modal>
      )}

      {viewingStatus && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setViewingStatus(null)}>
          <section className="status-viewer" style={{ backgroundColor: viewingStatus.backgroundColor }} dir={language === 'en' ? 'ltr' : 'rtl'}>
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
        <Modal title={uiText('مجتمع جديد', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setShowCommunityModal(false)}>
          <form className="group-form" onSubmit={createCommunity}>
            <label>
              {language === 'en' ? 'Community name' : 'اسم المجتمع'}
              <input required minLength={2} maxLength={80} value={communityName} onChange={(event) => setCommunityName(event.target.value)} />
            </label>
            <label>
              {language === 'en' ? 'Description' : 'الوصف'}
              <textarea maxLength={500} value={communityDesc} onChange={(event) => setCommunityDesc(event.target.value)} />
            </label>
            <button type="submit" className="primary-button" disabled={busy}>
              {language === 'en' ? 'Create community' : 'إنشاء المجتمع'}
            </button>
          </form>
        </Modal>
      )}

      {communityDetails && (
        <Modal title={communityDetails.community.name} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setCommunityDetails(null)}>
          <p className="modal-hint">{communityDetails.community.description || (language === 'en' ? 'No description.' : 'بدون وصف.')}</p>
          {!communityDetails.isMember && (
            <button type="button" className="primary-button" onClick={() => joinCommunity(communityDetails.community.id)}>
              {language === 'en' ? 'Join community' : 'انضمام للمجتمع'}
            </button>
          )}
          <div className="feed-section-title">{language === 'en' ? 'Groups' : 'مجموعات المجتمع'}</div>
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
                  <span>{chat.member_count} {language === 'en' ? 'members' : 'أعضاء'}</span>
                </div>
              </button>
            ))}
            {communityDetails.chats.length === 0 && (
              <p className="modal-hint">{language === 'en' ? 'No linked groups yet.' : 'لا توجد مجموعات مضافة بعد.'}</p>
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
                placeholder={language === 'en' ? 'New group name…' : 'اسم مجموعة جديدة داخل المجتمع…'}
              />
              <button type="submit" className="secondary-button"><Plus size={15} /></button>
            </form>
          )}
        </Modal>
      )}

      {showCallModal && (
        <Modal title={uiText('مكالمة جديدة', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={() => setShowCallModal(false)}>
          <div className="modal-list">
            {chats.map((chat) => (
              <div className="status-row call-log-row" key={chat.id}>
                <Avatar name={chatTitle(chat, user, language)} avatarUrl={chat.type === 'direct' ? chat.peer_avatar : null} group={chat.type === 'group'} small />
                <div className="status-row-copy"><strong>{chatTitle(chat, user, language)}</strong></div>
                <button type="button" className="icon-button" onClick={() => { setShowCallModal(false); onStartCall(chat, 'audio') }}><Phone size={17} /></button>
                <button type="button" className="icon-button" onClick={() => { setShowCallModal(false); onStartCall(chat, 'video') }}><Video size={17} /></button>
              </div>
            ))}
            {chats.length === 0 && <p className="modal-hint">{language === 'en' ? 'Start a chat first to place a call.' : 'ابدأ محادثة أولاً لتتمكن من الاتصال.'}</p>}
          </div>
        </Modal>
      )}
    </div>
  )
}
