import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const backend = { target: process.env.API_PROXY_TARGET ?? 'http://localhost:8000', changeOrigin: false }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    watch: { usePolling: true },
    proxy: { '/api': backend, '/admin': backend, '/static': backend },
  },
})