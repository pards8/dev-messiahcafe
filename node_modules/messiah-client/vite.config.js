import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,   // allows access from external devices
    port: 5173,  
    allowedHosts: [
      "subtruncate-ryder-unostentatiously.ngrok-free.dev", // your ngrok domain
    ], // keep your port
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
        timeout: 30000,
        ws: true, // Enable websocket proxying
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
        timeout: 30000,
      }
    }
  },
})
