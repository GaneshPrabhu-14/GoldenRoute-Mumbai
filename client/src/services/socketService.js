import { io } from 'socket.io-client'
import { getApiBase } from './apiClient'

export function createSocket(token) {
  const apiBase = getApiBase()
  const origin =
    apiBase.startsWith('http') ? new URL(apiBase).origin : window.location.origin
  return io(origin, {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
  })
}
