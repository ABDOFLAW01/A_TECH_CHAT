import { UserRound, UsersRound } from 'lucide-react'
import { resolveAssetUrl } from '../../utils/chat'

export default function Avatar({ name, group = false, small = false, online = false, avatarUrl, onPreview }) {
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
