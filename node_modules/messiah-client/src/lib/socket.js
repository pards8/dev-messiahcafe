import { io } from 'socket.io-client';
import { API_ORIGIN } from './api'

let socket;

const resolveBackendOrigin = () => {
  // Prefer explicit VITE_API_ORIGIN set at build time
  if (API_ORIGIN && API_ORIGIN !== '') return API_ORIGIN
  // Fallback: derive from the current page hostname and default API port (5000)
  if (typeof window !== 'undefined') {
    const loc = window.location
    const apiPort = import.meta.env.VITE_API_PORT || '5000'
    return `${loc.protocol}//${loc.hostname}:${apiPort}`
  }
  return 'http://localhost:5000'
}

export const getSocket = () => {
  if (!socket) {
    const origin = resolveBackendOrigin()
    socket = io(origin, { transports: ['websocket'] });
  }
  return socket;
}

export const joinUserRoom = (userId) => {
  getSocket().emit('joinUser', userId);
}

export const joinAdminRoom = () => {
  getSocket().emit('joinAdmin');
}
