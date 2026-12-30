import { uiText, uiTextPair } from '../constants/i18n.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, connectSocket, socket } from '../services/api'
import { errorText } from '../utils/chat'

const CALL_TIMEOUT_MS = 30_000

function mediaErrorText(error, language) {
  if (
    error?.message === 'Calls are not supported by this browser.' ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof RTCPeerConnection === 'undefined'
  ) {
    return uiTextPair('المكالمات تحتاج متصفحًا مدعومًا واتصالًا آمنًا.', 'Calls require a supported browser and a secure connection.', language)
  }
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return uiTextPair('اسمح باستخدام الميكروفون والكاميرا لبدء المكالمة.', 'Allow microphone and camera access to place the call.', language)
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return uiTextPair('لم يتم العثور على ميكروفون أو كاميرا.', 'No microphone or camera was found.', language)
  }
  return uiText(errorText(error), language)
}

export default function useCallSession({ user, chats, language, notify, refreshCalls }) {
  const [activeCall, setActiveCall] = useState(null)
  const [incomingCall, setIncomingCall] = useState(null)
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [muted, setMuted] = useState(false)
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const activeCallRef = useRef(null)
  const incomingCallRef = useRef(null)
  const localStreamRef = useRef(null)
  const remoteStreamRef = useRef(null)
  const peerConnectionRef = useRef(null)
  const ringtoneRef = useRef(null)
  const pendingSignalsRef = useRef([])
  const pendingIceRef = useRef([])
  const signalChainRef = useRef(Promise.resolve())

  const updateActiveCall = useCallback((next) => {
    const value = typeof next === 'function' ? next(activeCallRef.current) : next
    activeCallRef.current = value
    setActiveCall(value)
    return value
  }, [])

  const updateIncomingCall = useCallback((next) => {
    incomingCallRef.current = next
    setIncomingCall(next)
  }, [])

  const stopRingtone = useCallback(() => {
    const ringtone = ringtoneRef.current
    if (!ringtone) return
    window.clearInterval(ringtone.timer)
    ringtone.oscillators.forEach((oscillator) => {
      try { oscillator.stop() } catch { /* Oscillator may already be stopped. */ }
    })
    ringtone.context.close()
    ringtoneRef.current = null
  }, [])

  const startRingtone = useCallback(async () => {
    if (ringtoneRef.current) return
    const AudioContextType = window.AudioContext || window.webkitAudioContext
    if (!AudioContextType) return
    const context = new AudioContextType()
    try {
      await context.resume()
    } catch (error) {
      await context.close()
      if (error?.name !== 'NotAllowedError') notify(uiText(errorText(error), language))
      return
    }
    const gain = context.createGain()
    gain.gain.value = 0
    gain.connect(context.destination)
    const oscillators = [440, 480].map((frequency) => {
      const oscillator = context.createOscillator()
      oscillator.frequency.value = frequency
      oscillator.connect(gain)
      oscillator.start()
      return oscillator
    })
    const ringPulse = () => {
      const now = context.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(0, now)
      gain.gain.setValueAtTime(0.08, now + 0.05)
      gain.gain.setValueAtTime(0, now + 0.9)
      gain.gain.setValueAtTime(0.08, now + 1.05)
      gain.gain.setValueAtTime(0, now + 1.9)
    }
    ringPulse()
    ringtoneRef.current = {
      context,
      oscillators,
      timer: window.setInterval(ringPulse, 3000),
    }
  }, [language, notify])

  const cleanupCall = useCallback(() => {
    stopRingtone()
    peerConnectionRef.current?.close()
    peerConnectionRef.current = null
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    localStreamRef.current = null
    remoteStreamRef.current = null
    pendingSignalsRef.current = []
    pendingIceRef.current = []
    signalChainRef.current = Promise.resolve()
    setLocalStream(null)
    setRemoteStream(null)
    setMuted(false)
    setCameraEnabled(true)
    setElapsedSeconds(0)
    updateActiveCall(null)
    updateIncomingCall(null)
  }, [stopRingtone, updateActiveCall, updateIncomingCall])

  const createPeerConnection = useCallback(async (call, stream, iceServers) => {
    const connection = new RTCPeerConnection({ iceServers })
    peerConnectionRef.current = connection
    stream.getTracks().forEach((track) => connection.addTrack(track, stream))
    connection.onicecandidate = (event) => {
      if (!event.candidate) return
      socket?.emit('call_signal', {
        callId: call.id,
        signalType: 'ice-candidate',
        payload: event.candidate.toJSON(),
      })
    }
    connection.ontrack = (event) => {
      const streamFromPeer = event.streams?.[0]
      if (streamFromPeer) {
        remoteStreamRef.current = streamFromPeer
        setRemoteStream(streamFromPeer)
      } else {
        const nextStream = remoteStreamRef.current || new MediaStream()
        nextStream.addTrack(event.track)
        remoteStreamRef.current = nextStream
        setRemoteStream(nextStream)
      }
    }
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === 'connected') {
        updateActiveCall((current) => current?.id === call.id
          ? { ...current, phase: 'connected', connectedAtMs: Date.now() }
          : current)
      } else if (connection.connectionState === 'failed') {
        updateActiveCall((current) => current?.id === call.id
          ? { ...current, phase: 'failed' }
          : current)
        notify(uiTextPair('تعذر توصيل المكالمة. تحقق من الشبكة وحاول مرة أخرى.', 'The call could not connect. Check the network and try again.', language))
      }
    }
    return connection
  }, [language, notify, updateActiveCall])

  const sendOffer = useCallback(async (call) => {
    const connection = peerConnectionRef.current
    if (!connection || !call) return
    updateActiveCall((current) => current?.id === call.id
      ? { ...current, phase: 'connecting' }
      : current)
    const offer = await connection.createOffer()
    await connection.setLocalDescription(offer)
    socket?.emit('call_signal', {
      callId: call.id,
      signalType: 'offer',
      payload: connection.localDescription.toJSON(),
    })
  }, [updateActiveCall])

  const processCallSignal = useCallback(async (signal) => {
    const call = activeCallRef.current
    const connection = peerConnectionRef.current
    if (!call || String(call.id) !== String(signal.callId) || !connection) {
      pendingSignalsRef.current.push(signal)
      return
    }
    if (signal.signalType === 'offer') {
      await connection.setRemoteDescription(signal.payload)
      while (pendingIceRef.current.length) {
        await connection.addIceCandidate(pendingIceRef.current.shift())
      }
      const answer = await connection.createAnswer()
      await connection.setLocalDescription(answer)
      socket?.emit('call_signal', {
        callId: call.id,
        signalType: 'answer',
        payload: connection.localDescription.toJSON(),
      })
    } else if (signal.signalType === 'answer') {
      await connection.setRemoteDescription(signal.payload)
      while (pendingIceRef.current.length) {
        await connection.addIceCandidate(pendingIceRef.current.shift())
      }
    } else if (signal.signalType === 'ice-candidate') {
      if (connection.remoteDescription) await connection.addIceCandidate(signal.payload)
      else pendingIceRef.current.push(signal.payload)
    }
  }, [])

  const queueCallSignal = useCallback((signal) => {
    const call = activeCallRef.current
    if (!call || String(call.id) !== String(signal.callId) || !peerConnectionRef.current) {
      if (String(incomingCallRef.current?.id) === String(signal.callId)) {
        pendingSignalsRef.current.push(signal)
      }
      return
    }
    signalChainRef.current = signalChainRef.current
      .then(() => processCallSignal(signal))
      .catch((error) => notify(mediaErrorText(error, language)))
  }, [language, notify, processCallSignal])

  const finishCall = useCallback(async (status = 'ended') => {
    const call = activeCallRef.current || incomingCallRef.current
    if (!call) return
    const durationSeconds = call.connectedAtMs
      ? Math.max(0, Math.floor((Date.now() - call.connectedAtMs) / 1000))
      : 0
    cleanupCall()
    try {
      await api.patch(`/api/calls/${call.id}`, { status, durationSeconds })
      refreshCalls()
    } catch (error) {
      notify(uiText(errorText(error), language))
    }
  }, [cleanupCall, language, notify, refreshCalls])

  const acceptCall = useCallback(async () => {
    const call = incomingCallRef.current
    if (!call) return
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
        throw new Error('Calls are not supported by this browser.')
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.type === 'video',
      })
      localStreamRef.current = stream
      setLocalStream(stream)
      const { data: iceConfig } = await api.get('/api/calls/ice-config')
      const active = {
        ...call,
        direction: 'incoming',
        phase: 'connecting',
        connectedAtMs: null,
      }
      stopRingtone()
      updateIncomingCall(null)
      updateActiveCall(active)
      await createPeerConnection(active, stream, iceConfig.iceServers)
      await api.patch(`/api/calls/${call.id}`, { status: 'answered' })
      refreshCalls()
      const queuedSignals = pendingSignalsRef.current.splice(0)
        .filter((signal) => String(signal.callId) === String(call.id))
      for (const signal of queuedSignals) queueCallSignal(signal)
    } catch (error) {
      cleanupCall()
      try {
        await api.patch(`/api/calls/${call.id}`, { status: 'declined' })
      } catch (patchError) {
        notify(uiText(errorText(patchError), language))
      }
      notify(mediaErrorText(error, language))
    }
  }, [
    cleanupCall, createPeerConnection, language, notify, queueCallSignal, stopRingtone,
    refreshCalls, updateActiveCall, updateIncomingCall,
  ])

  const rejectCall = useCallback(() => finishCall('declined'), [finishCall])

  const startCall = useCallback(async (chat, type) => {
    if (activeCallRef.current || incomingCallRef.current) {
      notify(uiTextPair('لديك مكالمة نشطة بالفعل.', 'You are already in a call.', language))
      return
    }
    const resolvedChat = chats.find((entry) => String(entry.id) === String(chat.id)) || chat
    const chatType = resolvedChat.type || resolvedChat.chatType
    if (chatType !== 'direct') {
      notify(uiTextPair('المكالمات الصوتية والمرئية متاحة حاليًا في المحادثات الفردية فقط.', 'Voice and video calls are currently available in one-to-one chats only.', language))
      return
    }
    let stream
    let createdCall
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
        throw new Error('Calls are not supported by this browser.')
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      })
      const { data: iceConfig } = await api.get('/api/calls/ice-config')
      const { data } = await api.post('/api/calls', { chatId: resolvedChat.id, type })
      createdCall = data.call
      const active = {
        ...createdCall,
        direction: 'outgoing',
        phase: 'ringing',
        connectedAtMs: null,
        chatName: resolvedChat.peer_name || resolvedChat.name || chat.name || createdCall.callerName,
        avatarUrl: resolvedChat.peer_avatar || resolvedChat.peerAvatarUrl || null,
      }
      localStreamRef.current = stream
      setLocalStream(stream)
      updateActiveCall(active)
      await createPeerConnection(active, stream, iceConfig.iceServers)
      refreshCalls()
    } catch (error) {
      if (stream && stream !== localStreamRef.current) stream.getTracks().forEach((track) => track.stop())
      if (createdCall) {
        try {
          await api.patch(`/api/calls/${createdCall.id}`, { status: 'cancelled' })
        } catch (patchError) {
          notify(uiText(errorText(patchError), language))
        }
      }
      cleanupCall()
      notify(mediaErrorText(error, language))
    }
  }, [
    chats, cleanupCall, createPeerConnection, language, notify, refreshCalls,
    updateActiveCall,
  ])

  const handleCallStarted = useCallback((payload) => {
    refreshCalls()
    if (activeCallRef.current || incomingCallRef.current) {
      api.patch(`/api/calls/${payload.id}`, { status: 'declined' })
        .catch((error) => notify(uiText(errorText(error), language)))
      return
    }
    updateIncomingCall({
      ...payload,
      direction: 'incoming',
      phase: 'ringing',
      chatName: payload.callerName,
    })
    startRingtone().catch((error) => notify(uiText(errorText(error), language)))
  }, [language, notify, refreshCalls, startRingtone, updateIncomingCall])

  const handleCallUpdated = useCallback((update) => {
    const call = activeCallRef.current || incomingCallRef.current
    if (!call || String(call.id) !== String(update.id)) {
      refreshCalls()
      return
    }
    if (update.status === 'answered' && call.direction === 'outgoing' && call.phase === 'ringing') {
      sendOffer(call).catch((error) => {
        notify(mediaErrorText(error, language))
        finishCall('ended')
      })
      return
    }
    if (['missed', 'declined', 'cancelled', 'ended'].includes(update.status)) {
      cleanupCall()
      refreshCalls()
      if (update.status === 'missed' || update.status === 'declined') {
        notify(update.status === 'missed'
          ? uiTextPair('لم يتم الرد على المكالمة.', 'No answer.', language)
          : uiTextPair('تم رفض المكالمة.', 'The call was declined.', language))
      }
      return
    }
    if (update.status === 'answered' && call.direction === 'incoming') {
      updateActiveCall((current) => current?.id === update.id
        ? { ...current, phase: 'connecting' }
        : current)
    }
    refreshCalls()
  }, [
    cleanupCall, finishCall, language, notify, refreshCalls, sendOffer,
    updateActiveCall,
  ])

  useEffect(() => {
    if (!user) return undefined
    const activeSocket = connectSocket()
    if (!activeSocket) return undefined
    activeSocket.on('call_started', handleCallStarted)
    activeSocket.on('call_updated', handleCallUpdated)
    activeSocket.on('call_signal', queueCallSignal)
    return () => {
      activeSocket.off('call_started', handleCallStarted)
      activeSocket.off('call_updated', handleCallUpdated)
      activeSocket.off('call_signal', queueCallSignal)
    }
  }, [user, handleCallStarted, handleCallUpdated, queueCallSignal])

  useEffect(() => {
    if (!activeCall?.id || activeCall.phase !== 'ringing') return undefined
    const timeout = window.setTimeout(() => finishCall('missed'), CALL_TIMEOUT_MS)
    return () => window.clearTimeout(timeout)
  }, [activeCall?.id, activeCall?.phase, finishCall])

  useEffect(() => {
    if (!activeCall?.connectedAtMs || activeCall.phase !== 'connected') return undefined
    const updateElapsed = () => {
      setElapsedSeconds(Math.floor((Date.now() - activeCall.connectedAtMs) / 1000))
    }
    updateElapsed()
    const timer = window.setInterval(updateElapsed, 1000)
    return () => window.clearInterval(timer)
  }, [activeCall?.connectedAtMs, activeCall?.phase])

  useEffect(() => () => {
    peerConnectionRef.current?.close()
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    stopRingtone()
  }, [stopRingtone])

  const toggleMute = useCallback(() => {
    const nextMuted = !muted
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !nextMuted })
    setMuted(nextMuted)
  }, [muted])

  const toggleCamera = useCallback(() => {
    const nextEnabled = !cameraEnabled
    localStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = nextEnabled })
    setCameraEnabled(nextEnabled)
  }, [cameraEnabled])

  return {
    activeCall,
    incomingCall,
    localStream,
    remoteStream,
    muted,
    cameraEnabled,
    elapsedSeconds,
    startCall,
    acceptCall,
    rejectCall,
    finishCall,
    toggleMute,
    toggleCamera,
  }
}
