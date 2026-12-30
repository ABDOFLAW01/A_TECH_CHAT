import { uiTextPair } from '../../constants/i18n.js'
import { useEffect, useRef } from 'react'
import {
  Camera, CameraOff, Mic, MicOff, Phone, PhoneOff, Video,
} from 'lucide-react'
import Avatar from '../common/Avatar'

export default function CallOverlay({
  incomingCall,
  activeCall,
  localStream,
  remoteStream,
  muted,
  cameraEnabled,
  elapsedSeconds,
  language,
  onAccept,
  onReject,
  onHangup,
  onToggleMute,
  onToggleCamera,
}) {
  const remoteVideo = useRef(null)
  const localVideo = useRef(null)
  const remoteAudio = useRef(null)
  const call = activeCall || incomingCall
  const isIncoming = !activeCall && Boolean(incomingCall)
  const isVideo = call?.type === 'video'
  const peerName = call?.chatName || call?.callerName || (uiTextPair('جهة الاتصال', 'Contact', language))
  const peerAvatar = call?.avatarUrl || call?.peerAvatarUrl || call?.callerAvatarUrl || null
  const phase = activeCall?.phase
  const phaseLabel = isIncoming
    ? (uiTextPair('مكالمة واردة', 'Incoming call', language))
    : phase === 'connected'
      ? `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`
      : phase === 'ringing'
        ? (uiTextPair('جارٍ الاتصال…', 'Calling…', language))
        : phase === 'failed'
          ? (uiTextPair('فشل الاتصال', 'Connection failed', language))
        : (uiTextPair('جارٍ توصيل المكالمة…', 'Connecting…', language))

  useEffect(() => {
    if (remoteVideo.current) remoteVideo.current.srcObject = remoteStream || null
    if (remoteAudio.current) remoteAudio.current.srcObject = remoteStream || null
    if (localVideo.current) localVideo.current.srcObject = localStream || null
  }, [localStream, remoteStream, isVideo])

  if (!call) return null

  return (
    <div className={`call-overlay-backdrop ${isVideo && activeCall ? 'video-call-backdrop' : ''}`}>
      <section className={`call-overlay ${isVideo && activeCall ? 'video-call-overlay' : ''}`} role="dialog" aria-modal="true" aria-label={uiTextPair('المكالمة', 'Call', language)}>
        {isVideo && activeCall && (
          <div className="call-video-stage">
            {remoteStream
              ? <video ref={remoteVideo} autoPlay playsInline className="call-remote-video" />
              : <div className="call-video-placeholder"><Avatar name={peerName} avatarUrl={peerAvatar} /></div>}
            {localStream && <video ref={localVideo} autoPlay playsInline muted className="call-local-video" />}
          </div>
        )}

        {!isVideo && activeCall && remoteStream && (
          <audio ref={remoteAudio} autoPlay className="call-remote-audio" />
        )}

        {(!isVideo || isIncoming) && (
          <div className="call-avatar"><Avatar name={peerName} avatarUrl={peerAvatar} /></div>
        )}
        <h2>{peerName}</h2>
        <p className="call-phase">
          {isVideo ? <Video size={15} /> : <Phone size={15} />}
          {phaseLabel}
          {isIncoming && isVideo && ` · ${uiTextPair('فيديو', 'Video', language)}`}
        </p>

        {isIncoming ? (
          <div className="call-controls incoming-call-controls">
            <button type="button" className="call-control reject-call" onClick={onReject}>
              <PhoneOff size={21} /><span>{uiTextPair('رفض', 'Decline', language)}</span>
            </button>
            <button type="button" className="call-control accept-call" onClick={onAccept}>
              <Phone size={21} /><span>{uiTextPair('رد', 'Answer', language)}</span>
            </button>
          </div>
        ) : (
          <div className="call-controls">
            <button type="button" className={`call-control ${muted ? 'control-active' : ''}`} onClick={onToggleMute} title={muted ? (uiTextPair('فتح الميكروفون', 'Unmute', language)) : (uiTextPair('كتم الميكروفون', 'Mute', language))}>
              {muted ? <MicOff size={20} /> : <Mic size={20} />}
              <span>{muted ? (uiTextPair('فتح الصوت', 'Unmute', language)) : (uiTextPair('كتم', 'Mute', language))}</span>
            </button>
            {isVideo && (
              <button type="button" className={`call-control ${!cameraEnabled ? 'control-active' : ''}`} onClick={onToggleCamera} title={cameraEnabled ? (uiTextPair('إيقاف الكاميرا', 'Turn camera off', language)) : (uiTextPair('تشغيل الكاميرا', 'Turn camera on', language))}>
                {cameraEnabled ? <Camera size={20} /> : <CameraOff size={20} />}
                <span>{cameraEnabled ? (uiTextPair('الكاميرا', 'Camera', language)) : (uiTextPair('الكاميرا مغلقة', 'Camera off', language))}</span>
              </button>
            )}
            <button type="button" className="call-control reject-call" onClick={onHangup}>
              <PhoneOff size={21} /><span>{uiTextPair('إنهاء', 'End call', language)}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
