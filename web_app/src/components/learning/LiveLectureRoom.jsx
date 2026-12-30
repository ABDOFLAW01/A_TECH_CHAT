import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Video, VideoOff, X } from 'lucide-react'
import { api, socket } from '../../services/api'
import { uiTextPair } from '../../constants/i18n'

export default function LiveLectureRoom({ session, user, language, onClose }) {
  const [localStream, setLocalStream] = useState(null)
  const [remoteStreams, setRemoteStreams] = useState({})
  const [error, setError] = useState('')
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const localVideo = useRef(null)
  const t = (ar, en) => uiTextPair(ar, en, language)

  useEffect(() => {
    let active = true
    let stream
    let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }]
    const peers = new Map()
    const pendingCandidates = new Map()
    const roomId = Number(session.id)
    const sendSignal = (userId, payload) => {
      socket?.emit('live:signal', { sessionId: roomId, payload: { userId, ...payload } })
    }
    const createPeer = (rawUserId) => {
      const peerId = Number(rawUserId)
      if (!Number.isSafeInteger(peerId) || peerId <= 0 || peerId === Number(user.id)) return null
      if (peers.has(peerId)) return peers.get(peerId)
      const peer = new RTCPeerConnection({ iceServers })
      stream?.getTracks().forEach((track) => peer.addTrack(track, stream))
      peer.onicecandidate = (event) => {
        if (event.candidate) sendSignal(peerId, { candidate: event.candidate })
      }
      peer.ontrack = (event) => {
        if (!active) return
        setRemoteStreams((current) => ({ ...current, [peerId]: event.streams[0] }))
      }
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'failed' || peer.connectionState === 'closed') {
          setRemoteStreams((current) => {
            const next = { ...current }
            delete next[peerId]
            return next
          })
          peers.delete(peerId)
        }
      }
      peers.set(peerId, peer)
      return peer
    }
    const offerPeer = async (rawUserId) => {
      const peerId = Number(rawUserId)
      if (Number(user.id) >= peerId) return
      const peer = createPeer(peerId)
      if (!peer || peer.signalingState !== 'stable') return
      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)
      sendSignal(peerId, { description: peer.localDescription })
    }
    const onParticipants = ({ sessionId: incomingId, userIds = [] } = {}) => {
      if (Number(incomingId) !== roomId) return
      userIds.forEach((peerId) => { offerPeer(peerId).catch((reason) => setError(reason.message)) })
    }
    const onPeerJoined = ({ sessionId: incomingId, userId: peerId } = {}) => {
      if (Number(incomingId) === roomId) offerPeer(peerId).catch((reason) => setError(reason.message))
    }
    const onPeerLeft = ({ sessionId: incomingId, userId: peerId } = {}) => {
      if (Number(incomingId) !== roomId) return
      peers.get(Number(peerId))?.close()
      peers.delete(Number(peerId))
      setRemoteStreams((current) => {
        const next = { ...current }
        delete next[peerId]
        return next
      })
    }
    const onSignal = async ({ sessionId: incomingId, fromUserId, payload } = {}) => {
      if (Number(incomingId) !== roomId || Number(payload?.userId) !== Number(user.id)) return
      const peer = createPeer(fromUserId)
      if (!peer) return
      try {
        if (payload.description) {
          await peer.setRemoteDescription(payload.description)
          const candidates = pendingCandidates.get(Number(fromUserId)) || []
          for (const candidate of candidates) await peer.addIceCandidate(candidate)
          pendingCandidates.delete(Number(fromUserId))
          if (payload.description.type === 'offer') {
            const answer = await peer.createAnswer()
            await peer.setLocalDescription(answer)
            sendSignal(fromUserId, { description: peer.localDescription })
          }
        } else if (payload.candidate) {
          if (peer.remoteDescription) {
            await peer.addIceCandidate(payload.candidate)
          } else {
            const candidates = pendingCandidates.get(Number(fromUserId)) || []
            candidates.push(payload.candidate)
            pendingCandidates.set(Number(fromUserId), candidates)
          }
        }
      } catch (reason) {
        if (active) setError(reason.message)
      }
    }
    const onDisconnected = ({ sessionId: incomingId } = {}) => {
      if (Number(incomingId) === roomId) setError(t('انقطع اتصال غرفة المحاضرة.', 'The lecture room connection was lost.'))
    }
    socket?.on('live:participants', onParticipants)
    socket?.on('live:peer-joined', onPeerJoined)
    socket?.on('live:peer-left', onPeerLeft)
    socket?.on('live:signal', onSignal)
    socket?.on('disconnect', onDisconnected)

    async function join() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true })
        if (!active) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        setLocalStream(stream)
        const iceConfig = await api.get('/api/calls/ice-config')
        iceServers = iceConfig.data.iceServers || iceServers
        const { data } = await api.post(`/api/live-sessions/${roomId}/join`)
        if (Number(session.host_teacher_id) === Number(user.id) && session.status === 'scheduled') {
          await api.patch(`/api/live-sessions/${roomId}/status`, { status: 'live' })
        }
        socket?.emit('live:join', { sessionId: roomId, token: data.token }, (result) => {
          if (!active) return
          if (!result?.joined) setError(t('تعذر دخول المحاضرة؛ يجب أن تكون عضوًا بالمجتمع.', 'Could not join; you must be a community member.'))
        })
      } catch (reason) {
        if (active) setError(reason.response?.data?.error || reason.message || t('تعذر تشغيل الكاميرا أو الميكروفون.', 'Could not access the camera or microphone.'))
      }
    }
    join()
    return () => {
      active = false
      socket?.emit('live:leave', { sessionId: roomId })
      socket?.off('live:participants', onParticipants)
      socket?.off('live:peer-joined', onPeerJoined)
      socket?.off('live:peer-left', onPeerLeft)
      socket?.off('live:signal', onSignal)
      socket?.off('disconnect', onDisconnected)
      peers.forEach((peer) => peer.close())
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [session, user.id, language])

  useEffect(() => {
    if (localVideo.current && localStream) localVideo.current.srcObject = localStream
  }, [localStream])

  function toggleTrack(kind) {
    const tracks = kind === 'audio' ? localStream?.getAudioTracks() : localStream?.getVideoTracks()
    tracks?.forEach((track) => { track.enabled = !track.enabled })
    if (kind === 'audio') setMuted((value) => !value)
    else setCameraOff((value) => !value)
  }

  return (
    <div className="live-room-backdrop" role="dialog" aria-modal="true" aria-label={session.title}>
      <section className="live-room">
        <header>
          <strong>{session.title}</strong>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t('إغلاق', 'Close')}><X size={18} /></button>
        </header>
        {error && <p className="live-room-error" role="alert">{error}</p>}
        <div className="live-room-videos">
          <video ref={localVideo} autoPlay muted playsInline />
          {Object.entries(remoteStreams).map(([id, stream]) => (
            <video
              key={id}
              autoPlay
              playsInline
              ref={(node) => { if (node && node.srcObject !== stream) node.srcObject = stream }}
            />
          ))}
          {Object.keys(remoteStreams).length === 0 && (
            <div className="live-room-waiting">{t('بانتظار انضمام أعضاء المجتمع…', 'Waiting for community members to join…')}</div>
          )}
        </div>
        <footer>
          <button type="button" className="secondary-button" onClick={() => toggleTrack('audio')}>{muted ? <MicOff size={16} /> : <Mic size={16} />}</button>
          <button type="button" className="secondary-button" onClick={() => toggleTrack('video')}>{cameraOff ? <VideoOff size={16} /> : <Video size={16} />}</button>
          <button type="button" className="danger-button" onClick={onClose}>{t('مغادرة المحاضرة', 'Leave lecture')}</button>
        </footer>
      </section>
    </div>
  )
}
