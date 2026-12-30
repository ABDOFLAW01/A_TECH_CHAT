import { useState } from 'react'
import { UserRound, UsersRound } from 'lucide-react'
import { resolveAssetUrl } from '../../utils/chat'

export default function Avatar({
  name,
  group = false,
  small = false,
  online = false,
  avatarUrl,
  photoUrl,
  photo_url,
  avatar_url,
  onPreview,
}) {
  const rawAvatarUrl = avatarUrl || photoUrl || photo_url || avatar_url
  const imageUrl = resolveAssetUrl(rawAvatarUrl)
  const [failedImageUrl, setFailedImageUrl] = useState('')
  const imageAvailable = Boolean(imageUrl && imageUrl !== failedImageUrl)
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('')
  return (
    <div
      className={`avatar ${small ? 'small' : ''} ${group ? 'group-avatar' : ''} ${imageAvailable && onPreview ? 'avatar-previewable' : ''}`}
      role={imageAvailable && onPreview ? 'button' : undefined}
      tabIndex={imageAvailable && onPreview ? 0 : undefined}
      title={imageAvailable && onPreview ? 'عرض الصورة' : undefined}
      onClick={imageAvailable && onPreview ? (event) => {
        event.stopPropagation()
        onPreview(rawAvatarUrl)
      } : undefined}
      onKeyDown={imageAvailable && onPreview ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onPreview(rawAvatarUrl)
        }
      } : undefined}
    >
      {imageAvailable
        ? <img src={imageUrl} alt="" onError={() => setFailedImageUrl(imageUrl)} />
        : group
          ? <UsersRound size={small ? 18 : 22} />
          : (initials || <UserRound size={18} />)}
      {online && <i />}
    </div>
  )
}
