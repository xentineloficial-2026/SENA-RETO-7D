/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base de la API FastAPI. Vacío = mismo origen (proxy de Vite en desarrollo). */
  readonly VITE_API_URL?: string
  /** URL del proyecto de Supabase (https://<ref>.supabase.co). Vacío = modo local. */
  readonly VITE_SUPABASE_URL?: string
  /** Clave pública del proyecto (anon o publishable). Nunca la service_role. */
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
