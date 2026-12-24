import { uiText } from '../../constants/i18n'
import MessageBubble from './MessageBubble'

export default function MessageArea({
  messages,
  allMessages,
  chat,
  currentUserId,
  language,
  messagesEndRef,
  onContextMenuMessage,
  onContextMenuBackground,
  onReply,
  onReport,
  onReact,
  onPreview,
  onTouchStart,
  onTouchEnd,
}) {
  return (
    <div
      className="message-area"
      onContextMenu={(event) => {
        if (!event.target.closest('.message-bubble, button, a, input')) onContextMenuBackground(event)
      }}
    >
      <div className="encryption-note"><span>🛡️</span> {uiText('الحسابات محمية بكلمة مرور وتأكيد البريد الإلكتروني', language)}</div>
      <div className="date-pill">{uiText('اليوم', language)}</div>
      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          message={message}
          messages={allMessages}
          chat={chat}
          currentUserId={currentUserId}
          language={language}
          onPreview={onPreview}
          onContextMenu={onContextMenuMessage}
          onReply={onReply}
          onReport={onReport}
          onReact={onReact}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        />
      ))}
      <div ref={messagesEndRef} />
    </div>
  )
}
