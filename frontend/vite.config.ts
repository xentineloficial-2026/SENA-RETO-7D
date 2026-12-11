/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// En desarrollo, las peticiones a /api se redirigen al backend FastAPI.
const API_URL = process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': { target: API_URL, changeOrigin: true } },
  },
  preview: {
    port: 4173,
    proxy: { '/api': { target: API_URL, changeOrigin: true } },
  },
  test: {
    // Las pruebas de hooks declaran "@vitest-environment jsdom" en su primera línea.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
