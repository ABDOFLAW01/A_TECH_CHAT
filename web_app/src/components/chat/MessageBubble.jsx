import { useRef, useState } from 'react'
import { Bookmark, Flag, Languages, MoreVertical, Pin, Reply } from 'lucide-react'
import Avatar from '../common/Avatar'
import StatusMark from '../common/StatusMark'
import { AttachmentMessage, MessageText } from './MessageContent'
import { uiText, uiTextPair } from '../../constants/i18n'
import { errorText, formatTime } from '../../utils/chat'
import { translateText } from '../../services/translation'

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
  const [translationResult, setTranslationResult] = useState(null)
  const [translationFailure, setTranslationFailure] = useState(null)
  const [busyRequest, setBusyRequest] = useState(null)
  const translationRequest = useRef(0)
  const translationKey = `${message.id}:${language}:${message.text}`
  const translatedText = translationResult?.key === translationKey ? translationResult.text : ''
  const translationError = translationFailure?.key === translationKey ? translationFailure.text : ''
  const translationBusy = busyRequest?.key === translationKey

  async function toggleTranslation() {
    if (translatedText) {
      setTranslationResult(null)
      setTranslationFailure(null)
      return
    }
    const consentKey = `myMemoryTranslationConsent:${currentUserId}`
    if (!localStorage.getItem(consentKey)) {
      const accepted = window.confirm([
        'سيُرسل نص هذه الرسالة إلى MyMemory للترجمة، وقد تحتفظ الخدمة بالمقاطع وفق شروطها. هل تريد المتابعة؟',
        'This message will be sent to MyMemory for translation. The service may retain submitted text under its terms. Continue?',
      ].join('\n\n'))
      if (!accepted) return
      localStorage.setItem(consentKey, 'accepted')
    }
    const requestId = ++translationRequest.current
    setBusyRequest({ key: translationKey, id: requestId })
    setTranslationFailure(null)
    try {
      const result = await translateText(message.text, language)
      setTranslationResult({ key: translationKey, text: result.translatedText })
    } catch (error) {
      setTranslationFailure({ key: translationKey, text: uiText(errorText(error), language) })
    } finally {
      setBusyRequest((current) => current?.id === requestId ? null : current)
    }
  }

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
        {!message.is_deleted && message.text && (
          <>
            <MessageText text={message.text} />
            {translatedText && <p className="translated-message">{translatedText}</p>}
            {translationError && <p className="translation-error" role="status">{uiText(translationError, language)}</p>}
          </>
        )}
        {(message.pinned || message.starred) && (
          <div className="message-flags">
            {message.pinned && <span><Pin size={12} /> {uiTextPair('مثبتة', 'Pinned', language)}</span>}
            {message.starred && <span><Bookmark size={12} /> {uiTextPair('مميزة', 'Starred', language)}</span>}
          </div>
        )}
        <footer>
          <time>{formatTime(message.created_at, language)}</time>
          {isMine && <StatusMark status={message.status} />}
          {!message.is_deleted && message.text && (
            <button
              type="button"
              className="message-action translate-message"
              title={translationBusy
                ? uiTextPair('جارٍ الترجمة', 'Translating', language)
                : uiTextPair(translatedText ? 'إخفاء الترجمة' : 'ترجمة الرسالة', translatedText ? 'Hide translation' : 'Translate message', language)}
              aria-label={translationBusy
                ? uiTextPair('جارٍ الترجمة', 'Translating', language)
                : uiTextPair(translatedText ? 'إخفاء الترجمة' : 'ترجمة الرسالة', translatedText ? 'Hide translation' : 'Translate message', language)}
              aria-busy={translationBusy}
              onClick={toggleTranslation}
              disabled={translationBusy}
            >
              {translationBusy ? '…' : <Languages size={14} />}
            </button>
          )}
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
