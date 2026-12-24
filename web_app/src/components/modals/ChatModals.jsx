import { MapPin } from 'lucide-react'
import Avatar from '../common/Avatar'
import Modal from '../common/Modal'
import { ROLE_CHOICES, uiText } from '../../constants/i18n'
import { formatTime, resolveAssetUrl } from '../../utils/chat'

export function ChatInfoModal({ details, userId, language, onClose, onPreview }) {
  const contact = details.members.find((member) => Number(member.id) !== Number(userId)) || details.members[0]
  return (
    <Modal title={uiText(details.chat.type === 'group' ? 'معلومات المجموعة' : 'معلومات جهة الاتصال', language)} dir={language === 'en' ? 'ltr' : 'rtl'} onClose={onClose}>
      {details.chat.type !== 'group' && (
        <button type="button" className="chat-info-cover" onClick={() => contact?.coverUrl && onPreview(contact.coverUrl)}>
          {contact?.coverUrl && <img src={resolveAssetUrl(contact.coverUrl)} alt="" />}
        </button>
      )}
      <div className="chat-info-card">
        <Avatar name={details.chat.name || contact?.name} avatarUrl={contact?.avatarUrl} group={details.chat.type === 'group'} onPreview={onPreview} />
        <strong>{details.chat.name || contact?.name || uiText('محادثة', language)}</strong>
        <span>{details.members.length} {uiText('أعضاء', language)}</span>
        {details.chat.type !== 'group' && contact?.about && <p className="contact-profile-bio">{contact.about}</p>}
        {details.chat.type !== 'group' && contact?.location && (
          <span className="contact-profile-location"><MapPin size={13} /> {contact.location}</span>
        )}
      </div>
      <div className="chat-info-members">
        {details.members.map((member) => (
          <div className="chat-info-member" key={member.id}>
            <Avatar name={member.name} avatarUrl={member.avatarUrl} small onPreview={onPreview} />
            <div>
              <strong>{member.name}</strong>
              <small>{member.isOnline ? uiText('متصل الآن', language) : `${uiText('آخر ظهور', language)} ${formatTime(member.lastSeen, language) || uiText('غير متاح', language)}`}</small>
            </div>
            <span>{uiText(ROLE_CHOICES.find((role) => role.role === member.role)?.label || 'عضو', language)}</span>
          </div>
        ))}
      </div>
    </Modal>
  )
}

export function MessageInfoModal({ message, language, onClose }) {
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
