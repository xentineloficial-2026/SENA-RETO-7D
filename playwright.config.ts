import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Pruebas end-to-end (specs/acceptance-tests.spec.ts): levantan la API y el frontend reales en
 * "modo local" (sin nube) sobre una base SQLite nueva con los datos semilla y los usuarios demo.
 *
 *   npm install && npx playwright install chromium   (solo la primera vez)
 *   npm run test:e2e
 *
 * Con E2E_BASE_URL se prueban contra un despliegue ya en marcha (no se levantan servidores).
 */
const PUERTO_API = Number(process.env.E2E_PUERTO_API ?? 8001)
const PUERTO_WEB = Number(process.env.E2E_PUERTO_WEB ?? 5174)
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PUERTO_WEB}`

// Se fija una sola vez en el proceso principal; los workers la heredan.
process.env.E2E_DB ??= join(tmpdir(), `bienestar-e2e-${Date.now()}.db`)
process.env.E2E_DEMO_PASSWORD ??= 'Bienestar2026!'

const python =
  process.env.E2E_PYTHON ?? (existsSync('backend/.venv/bin/python') ? '.venv/bin/python' : 'python')

export default defineConfig({
  testDir: 'specs',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1, // las pruebas comparten la base de datos de la API
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: `${python} -m uvicorn app.main:app --host 127.0.0.1 --port ${PUERTO_API}`,
          cwd: 'backend',
          url: `http://127.0.0.1:${PUERTO_API}/api/health`,
          reuseExistingServer: false,
          timeout: 60_000,
          env: {
            DATABASE_URL: `sqlite:///${process.env.E2E_DB}`,
            SEED_ON_STARTUP: 'true',
            AUTH_MODE: 'local',
            JWT_SECRET: 'secreto-de-pruebas-e2e-no-usar-en-produccion-0123456789',
            DEMO_USUARIOS: 'true',
            DEMO_PASSWORD: process.env.E2E_DEMO_PASSWORD,
            CORS_ORIGINS: BASE_URL,
          },
        },
        {
          command: `npm run dev -- --host 127.0.0.1 --port ${PUERTO_WEB} --strictPort`,
          cwd: 'frontend',
          url: BASE_URL,
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            VITE_PROXY_TARGET: `http://127.0.0.1:${PUERTO_API}`,
            VITE_API_URL: '',
            VITE_SUPABASE_URL: '',
            VITE_SUPABASE_ANON_KEY: '',
          },
        },
      ],
})
