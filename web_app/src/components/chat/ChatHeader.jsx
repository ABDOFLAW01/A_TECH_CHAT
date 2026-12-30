import { ArrowLeft, MoreVertical, Phone, Search, Video } from 'lucide-react'
import Avatar from '../common/Avatar'
import { uiText, uiTextPair } from '../../constants/i18n'
import { formatTime } from '../../utils/chat'

export default function ChatHeader({
  chat,
  title,
  avatarUrl,
  typing,
  language,
  onBack,
  onPreview,
  onVideoCall,
  onVoiceCall,
  onSearch,
  onMore,
}) {
  const subtitle = typing
    ? uiText('يكتب الآن…', language)
    : chat.type === 'group'
      ? `${chat.member_count || 0} ${uiTextPair('أعضاء', 'members', language)}`
      : chat.peer_is_online
        ? uiText('متصل الآن', language)
        : `${uiText('آخر ظهور', language)} ${formatTime(chat.peer_last_seen, language) || uiText('غير متاح', language)}`

  return (
    <div className="conversation-header">
      <button type="button" className="icon-button mobile-back" onClick={onBack}>
        <ArrowLeft />
      </button>
      <Avatar
        key={chat.id}
        name={title}
        avatarUrl={avatarUrl}
        group={chat.type === 'group'}
        small
        onPreview={onPreview}
      />
      <div className="conversation-person">
        <strong>{title}</strong>
        <span>{subtitle}</span>
      </div>
      <div className="header-actions">
        <button type="button" className="icon-button" title={uiText('مكالمة فيديو', language)} onClick={onVideoCall}><Video /></button>
        <button type="button" className="icon-button" title={uiText('مكالمة صوتية', language)} onClick={onVoiceCall}><Phone /></button>
        <button type="button" className="icon-button" title={uiText('بحث في المحادثة', language)} onClick={onSearch}><Search /></button>
        <button type="button" className="icon-button" title={uiText('المزيد', language)} onClick={onMore}><MoreVertical /></button>
      </div>
    </div>
  )
}
