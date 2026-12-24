import { Bookmark, Flag, MoreVertical, Pin, Reply } from 'lucide-react'
import Avatar from '../common/Avatar'
import StatusMark from '../common/StatusMark'
import { AttachmentMessage, MessageText } from './MessageContent'
import { uiText } from '../../constants/i18n'
import { formatTime } from '../../utils/chat'

export default function MessageBubble({
  message,
  messages,
  chat,
  currentUserId,
  language,
  onPreview,
  onContextMenu,
  onReply,
  onReport,
  onReact,
  onTouchStart,
  onTouchEnd,
}) {
  const isMine = String(message.sender_id) === String(currentUserId)
  const quoted = messages.find((item) => Number(item.id) === Number(message.reply_to))

  return (
    <div
      className={`message-line ${isMine ? 'outgoing' : 'incoming'}`}
      onContextMenu={(event) => onContextMenu(event, message)}
      onTouchStart={onTouchStart}
      onTouchEnd={(event) => onTouchEnd(event, message)}
    >
      <article className={`message-bubble ${isMine ? 'mine' : ''}`}>
        {!isMine && chat.type === 'group' && (
          <Avatar name={message.sender_name} avatarUrl={message.sender_avatar_url} small onPreview={onPreview} />
        )}
        {message.reply_to && (
          <div className="reply-quote">
            <strong>{quoted?.sender_name || uiText('رسالة سابقة', language)}</strong>
            <span>{quoted?.text || quoted?.file_name || uiText('مرفق', language)}</span>
          </div>
        )}
        {message.is_deleted
          ? <p className="deleted-message">{uiText(message.text, language)}</p>
          : message.file_url && <AttachmentMessage message={message} onPreview={onPreview} />}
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
          <button type="button" className="message-action" title={uiText('رد', language)} onClick={() => onReply(message)}>
            <Reply size={14} />
          </button>
          {!isMine && (
            <button type="button" className="message-action" title={uiText('الإبلاغ عن الرسالة', language)} onClick={() => onReport(message)}>
              <Flag size={14} />
            </button>
          )}
          <button type="button" className="message-action" title={uiText('خيارات الرسالة', language)} onClick={(event) => onContextMenu(event, message)}>
            <MoreVertical size={14} />
          </button>
        </footer>
        {message.reactions?.length > 0 && (
          <div className="reaction-list">
            {[...new Set(message.reactions.map((reaction) => reaction.emoji))].map((emoji) => {
              const reactions = message.reactions.filter((reaction) => reaction.emoji === emoji)
              return (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => onReact(message, emoji)}
                  className={reactions.some((reaction) => Number(reaction.userId ?? reaction.user_id) === Number(currentUserId)) ? 'reacted' : ''}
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
}
