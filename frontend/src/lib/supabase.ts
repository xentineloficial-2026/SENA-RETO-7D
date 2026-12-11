import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const clave = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

/** true cuando el frontend está conectado a un proyecto de Supabase (Auth + Realtime). */
export const supabaseConfigurado = url !== '' && clave !== ''

/**
 * Cliente único de Supabase. Es null en "modo local": sin VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
 * la aplicación usa el login de la API y su canal de eventos (SSE), y funciona sin conexión a la nube.
 */
export const supabase: SupabaseClient | null = supabaseConfigurado
  ? createClient(url, clave, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'bienestar.supabase.auth' },
      realtime: { params: { eventsPerSecond: 10 } },
    })
  : null
