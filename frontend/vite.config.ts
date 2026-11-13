import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Geliştirmede /api istekleri FastAPI'ye gider; anahtarlar yalnızca backend'de kalır.
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
