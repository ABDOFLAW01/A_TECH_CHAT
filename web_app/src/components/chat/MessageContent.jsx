import { ExternalLink, FileText } from 'lucide-react'
import { resolveAssetUrl } from '../../utils/chat'

export function AttachmentMessage({ message, onPreview }) {
  const url = resolveAssetUrl(message.file_url)
  if (message.file_type?.startsWith('image/')) {
    return (
      <button type="button" onClick={() => onPreview(message.file_url)} className="image-attachment">
        <img src={url} alt={message.file_name || 'صورة'} />
        <span>{message.file_name}</span>
      </button>
    )
  }
  if (message.file_type?.startsWith('audio/')) {
    return <audio controls src={url} className="audio-attachment" />
  }
  if (message.file_type?.startsWith('video/')) {
    return <video controls src={url} className="video-attachment" />
  }
  return (
    <a className="file-attachment" href={url} target="_blank" rel="noreferrer">
      <FileText size={22} />
      <span>{message.file_name || 'ملف مرفق'}</span>
    </a>
  )
}

export function MessageText({ text }) {
  const match = text.match(/https?:\/\/[^\s<]+/i)
  let link = null
  if (match) {
    try {
      link = new URL(match[0])
    } catch {
      link = null
    }
  }
  return (
    <>
      <p className="message-text">{text}</p>
      {link && (
        <a className="link-preview" href={link.href} target="_blank" rel="noreferrer">
          <ExternalLink size={16} />
          <span><strong>{link.hostname}</strong><small>{link.href}</small></span>
        </a>
      )}
    </>
  )
}
