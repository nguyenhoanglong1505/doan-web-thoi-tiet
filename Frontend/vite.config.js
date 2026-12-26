import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': { target: process.env.WEATHER_BACKEND_URL || 'http://localhost:3000', changeOrigin: true } },
  },
  preview: {
    proxy: { '/api': { target: process.env.WEATHER_BACKEND_URL || 'http://localhost:3000', changeOrigin: true } },
  },
})
