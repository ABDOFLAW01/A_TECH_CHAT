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
  const peerName = call?.chatName || call?.callerName || (language === 'en' ? 'Contact' : 'جهة الاتصال')
  const peerAvatar = call?.avatarUrl || call?.peerAvatarUrl || call?.callerAvatarUrl || null
  const phase = activeCall?.phase
  const phaseLabel = isIncoming
    ? (language === 'en' ? 'Incoming call' : 'مكالمة واردة')
    : phase === 'connected'
      ? `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`
      : phase === 'ringing'
        ? (language === 'en' ? 'Calling…' : 'جارٍ الاتصال…')
        : phase === 'failed'
          ? (language === 'en' ? 'Connection failed' : 'فشل الاتصال')
        : (language === 'en' ? 'Connecting…' : 'جارٍ توصيل المكالمة…')

  useEffect(() => {
    if (remoteVideo.current) remoteVideo.current.srcObject = remoteStream || null
    if (remoteAudio.current) remoteAudio.current.srcObject = remoteStream || null
    if (localVideo.current) localVideo.current.srcObject = localStream || null
  }, [localStream, remoteStream, isVideo])

  if (!call) return null

  return (
    <div className={`call-overlay-backdrop ${isVideo && activeCall ? 'video-call-backdrop' : ''}`}>
      <section className={`call-overlay ${isVideo && activeCall ? 'video-call-overlay' : ''}`} role="dialog" aria-modal="true" aria-label={language === 'en' ? 'Call' : 'المكالمة'}>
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
          {isIncoming && isVideo && ` · ${language === 'en' ? 'Video' : 'فيديو'}`}
        </p>

        {isIncoming ? (
          <div className="call-controls incoming-call-controls">
            <button type="button" className="call-control reject-call" onClick={onReject}>
              <PhoneOff size={21} /><span>{language === 'en' ? 'Decline' : 'رفض'}</span>
            </button>
            <button type="button" className="call-control accept-call" onClick={onAccept}>
              <Phone size={21} /><span>{language === 'en' ? 'Answer' : 'رد'}</span>
            </button>
          </div>
        ) : (
          <div className="call-controls">
            <button type="button" className={`call-control ${muted ? 'control-active' : ''}`} onClick={onToggleMute} title={muted ? (language === 'en' ? 'Unmute' : 'فتح الميكروفون') : (language === 'en' ? 'Mute' : 'كتم الميكروفون')}>
              {muted ? <MicOff size={20} /> : <Mic size={20} />}
              <span>{muted ? (language === 'en' ? 'Unmute' : 'فتح الصوت') : (language === 'en' ? 'Mute' : 'كتم')}</span>
            </button>
            {isVideo && (
              <button type="button" className={`call-control ${!cameraEnabled ? 'control-active' : ''}`} onClick={onToggleCamera} title={cameraEnabled ? (language === 'en' ? 'Turn camera off' : 'إيقاف الكاميرا') : (language === 'en' ? 'Turn camera on' : 'تشغيل الكاميرا')}>
                {cameraEnabled ? <Camera size={20} /> : <CameraOff size={20} />}
                <span>{cameraEnabled ? (language === 'en' ? 'Camera' : 'الكاميرا') : (language === 'en' ? 'Camera off' : 'الكاميرا مغلقة')}</span>
              </button>
            )}
            <button type="button" className="call-control reject-call" onClick={onHangup}>
              <PhoneOff size={21} /><span>{language === 'en' ? 'End call' : 'إنهاء'}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
