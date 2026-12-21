import axios from 'axios'
import { io } from 'socket.io-client'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'
export const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
})

export let socket = null
let socketToken = null

export function setSession(token, user) {
  if (token) {
    sessionStorage.setItem('accessToken', token)
    api.defaults.headers.common.Authorization = `Bearer ${token}`
  } else {
    sessionStorage.removeItem('accessToken')
    delete api.defaults.headers.common.Authorization
    disconnectSocket()
  }
  if (user) sessionStorage.setItem('chatUser', JSON.stringify(user))
  else sessionStorage.removeItem('chatUser')
}

export function disconnectSocket() {
  socket?.disconnect()
  socket = null
  socketToken = null
}

export function connectSocket(token = sessionStorage.getItem('accessToken')) {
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

const storedToken = sessionStorage.getItem('accessToken')
if (storedToken) {
  api.defaults.headers.common.Authorization = `Bearer ${storedToken}`
}
