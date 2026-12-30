import axios from 'axios'
import { io } from 'socket.io-client'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'
export const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
})

function readSessionValue(key) {
  const saved = localStorage.getItem(key)
  const legacy = sessionStorage.getItem(key)
  if (saved !== null) {
    if (legacy !== null) sessionStorage.removeItem(key)
    return saved
  }
  if (legacy === null) return null
  localStorage.setItem(key, legacy)
  sessionStorage.removeItem(key)
  return legacy
}

export function getSessionToken() {
  return readSessionValue('accessToken')
}

export function getSessionUser() {
  const storedUser = readSessionValue('chatUser')
  if (!storedUser) return null
  try {
    const user = JSON.parse(storedUser)
    return user && typeof user === 'object' ? user : null
  } catch {
    return null
  }
}

api.interceptors.request.use((config) => {
  const token = getSessionToken()
  const headers = config.headers || {}
  if (typeof headers.set === 'function') {
    if (token) headers.set('Authorization', `Bearer ${token}`)
    else headers.delete('Authorization')
  } else if (token) {
    headers.Authorization = `Bearer ${token}`
  } else {
    delete headers.Authorization
    delete headers.authorization
  }
  config.headers = headers
  return config
})

api.interceptors.response.use(undefined, (error) => {
  const status = error.response?.status
  const url = error.config?.url || '(unknown URL)'
  const routeCheck = status === 404 &&
    (url.includes('/api/users/me') || url.includes('/api/resources'))
  if (status === 401 || routeCheck) {
    const headers = error.config?.headers
    const authorization = typeof headers?.get === 'function'
      ? headers.get('Authorization')
      : headers?.Authorization || headers?.authorization
    const serverMessage = error.response?.data?.error || error.response?.data?.message
    const reason = status === 404
      ? 'API route mismatch or missing route'
      : serverMessage === 'التوكن مطلوب'
        ? authorization
          ? 'server reports a missing Authorization header although the client sent one; check proxy/header forwarding'
          : 'Authorization header is missing because no session token is available'
        : serverMessage === 'التوكن غير صالح أو منتهي'
          ? 'server rejected the token as invalid or expired'
          : !authorization
            ? 'Authorization header is missing'
            : `server rejected the authenticated request${serverMessage ? `: ${serverMessage}` : ''}`
    console.warn('[api] Auth or route failure', {
      method: error.config?.method?.toUpperCase(),
      url,
      status,
      reason,
    })
  }
  return Promise.reject(error)
})

export let socket = null
let socketToken = null

export function setSession(token, user) {
  const normalizedToken = typeof token === 'string' ? token.trim() : ''
  if (normalizedToken) {
    localStorage.setItem('accessToken', normalizedToken)
    sessionStorage.removeItem('accessToken')
    api.defaults.headers.common.Authorization = `Bearer ${normalizedToken}`
  } else {
    localStorage.removeItem('accessToken')
    sessionStorage.removeItem('accessToken')
    delete api.defaults.headers.common.Authorization
    disconnectSocket()
  }
  if (user) {
    const serializedUser = JSON.stringify(user)
    localStorage.setItem('chatUser', serializedUser)
    sessionStorage.removeItem('chatUser')
  } else {
    localStorage.removeItem('chatUser')
    sessionStorage.removeItem('chatUser')
  }
}

export function disconnectSocket() {
  socket?.disconnect()
  socket = null
  socketToken = null
}

export function connectSocket(token = getSessionToken()) {
  if (!token) {
    disconnectSocket()
    return null
  }
  if (socket && socketToken === token) {
    if (!socket.connected && !socket.active) socket.connect()
    return socket
  }
  disconnectSocket()
  socketToken = token
  socket = io(API_URL, {
    transports: ['websocket', 'polling'],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  })
  return socket
}

const storedToken = getSessionToken()
if (storedToken) {
  api.defaults.headers.common.Authorization = `Bearer ${storedToken}`
}
