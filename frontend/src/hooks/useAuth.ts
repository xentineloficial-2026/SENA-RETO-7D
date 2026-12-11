import { useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api, ApiError, configurarSesionHttp } from '../api/client'
import type { SesionLocal } from '../api/types'
import { tienePermiso, type Permiso, type Usuario } from '../lib/permisos'
import { supabase } from '../lib/supabase'

export type ModoAuth = 'local' | 'supabase'
export type EstadoSesion = 'cargando' | 'anonimo' | 'autenticado'

/**
 * Origen de la sesión. Hay dos: Supabase Auth (producción) y el login de la API (modo local, sin nube).
 * En ambos casos el rol NO viene del token: la API lo lee de la tabla `profiles` en GET /api/auth/me.
 */
export interface ProveedorAuth {
  modo: ModoAuth
  /** Token de una sesión guardada y vigente, o null. */
  restaurar(): Promise<string | null>
  /** Valida credenciales y devuelve el token de acceso. Lanza Error con un mensaje para el usuario. */
  iniciar(email: string, password: string): Promise<string>
  cerrar(): Promise<void>
  /** Token vigente para adjuntar a cada petición (Supabase lo renueva solo). */
  token(): Promise<string | null>
  /** Avisa cuando la sesión termina fuera de esta pestaña (otra pestaña, expiración). */
  alTerminarFuera(cb: () => void): () => void
}

const CLAVE_LOCAL = 'bienestar.sesion'

interface SesionGuardada {
  token: string
  expira: string
}

function leerSesionLocal(): SesionGuardada | null {
  try {
    const raw = localStorage.getItem(CLAVE_LOCAL)
    if (!raw) return null
    const s = JSON.parse(raw) as SesionGuardada
    if (!s.token || !s.expira || new Date(s.expira).getTime() <= Date.now()) {
      localStorage.removeItem(CLAVE_LOCAL)
      return null
    }
    return s
  } catch {
    return null
  }
}

/** Modo local: POST /api/auth/login emite un JWT firmado por la API. */
export function crearProveedorLocal(): ProveedorAuth {
  return {
    modo: 'local',
    restaurar: async () => leerSesionLocal()?.token ?? null,
    async iniciar(email, password) {
      const s = await api.post<SesionLocal>('/api/auth/login', { email, password }, { anonima: true })
      localStorage.setItem(CLAVE_LOCAL, JSON.stringify({ token: s.access_token, expira: s.expira_en }))
      return s.access_token
    },
    cerrar: async () => localStorage.removeItem(CLAVE_LOCAL),
    token: async () => leerSesionLocal()?.token ?? null,
    alTerminarFuera(cb) {
      const escuchar = (e: StorageEvent) => {
        if (e.key === CLAVE_LOCAL && e.newValue === null) cb()
      }
      window.addEventListener('storage', escuchar)
      return () => window.removeEventListener('storage', escuchar)
    },
  }
}

/** Traduce los errores de Supabase Auth a mensajes claros en español. */
export function mensajeErrorSupabase(error: { code?: string; status?: number; message?: string; name?: string }): string {
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message ?? '')) {
    return 'Correo o contraseña incorrectos.'
  }
  if (error.code === 'email_not_confirmed') return 'El correo aún no ha sido confirmado. Revise su bandeja de entrada.'
  if (error.code === 'user_banned') return 'Su usuario está deshabilitado. Contacte al coordinador de Bienestar.'
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    return 'Demasiados intentos fallidos. Espere unos minutos e intente de nuevo.'
  }
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) {
    return 'No hay conexión con el servicio de autenticación. Verifique su conexión a internet.'
  }
  return error.message || 'No se pudo iniciar sesión.'
}

/** Producción: Supabase Auth (correo y contraseña) en el proyecto de la organización. */
export function crearProveedorSupabase(cliente: SupabaseClient): ProveedorAuth {
  const tokenActual = async () => (await cliente.auth.getSession()).data.session?.access_token ?? null
  return {
    modo: 'supabase',
    restaurar: tokenActual,
    async iniciar(email, password) {
      const { data, error } = await cliente.auth.signInWithPassword({ email, password })
      if (error || !data.session) throw new Error(mensajeErrorSupabase(error ?? {}))
      return data.session.access_token
    },
    async cerrar() {
      await cliente.auth.signOut().catch(() => undefined)
    },
    token: tokenActual,
    alTerminarFuera(cb) {
      const { data } = cliente.auth.onAuthStateChange((evento) => {
        if (evento === 'SIGNED_OUT') cb()
      })
      return () => data.subscription.unsubscribe()
    },
  }
}

export interface AuthContexto {
  modo: ModoAuth
  estado: EstadoSesion
  usuario: Usuario | null
  /** Mensaje para la pantalla de login (sesión expirada, sin rol, sin conexión). */
  aviso: string | null
  iniciarSesion: (email: string, password: string) => Promise<Usuario>
  cerrarSesion: (aviso?: string) => Promise<void>
  puede: (permiso: Permiso) => boolean
  obtenerToken: () => Promise<string | null>
}

const Contexto = createContext<AuthContexto | null>(null)

function proveedorPorDefecto(): ProveedorAuth {
  return supabase ? crearProveedorSupabase(supabase) : crearProveedorLocal()
}

export function AuthProvider({ children, proveedor }: { children: ReactNode; proveedor?: ProveedorAuth }) {
  const queryClient = useQueryClient()
  const prov = useMemo(() => proveedor ?? proveedorPorDefecto(), [proveedor])
  const [estado, setEstado] = useState<EstadoSesion>('cargando')
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const cerrando = useRef(false)

  const cerrarSesion = useCallback(
    async (mensaje?: string) => {
      if (cerrando.current) return
      cerrando.current = true
      try {
        await prov.cerrar()
      } finally {
        queryClient.clear()
        try {
          sessionStorage.removeItem('bienestar.filtros')
        } catch {
          /* sin almacenamiento */
        }
        setUsuario(null)
        setEstado('anonimo')
        setAviso(mensaje ?? null)
        cerrando.current = false
      }
    },
    [prov, queryClient],
  )

  // Restaura la sesión guardada al abrir la aplicación.
  useEffect(() => {
    let vigente = true
    ;(async () => {
      const token = await prov.restaurar().catch(() => null)
      if (!vigente) return
      if (!token) {
        setEstado('anonimo')
        return
      }
      try {
        const yo = await api.get<Usuario>('/api/auth/me', undefined, { token })
        if (!vigente) return
        setUsuario(yo)
        setEstado('autenticado')
      } catch (e) {
        if (!vigente) return
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) await prov.cerrar()
        setAviso(e instanceof Error ? e.message : 'No se pudo restaurar la sesión.')
        setEstado('anonimo')
      }
    })()
    return () => {
      vigente = false
    }
  }, [prov])

  // Toda petición a la API lleva el token; un 401 cierra la sesión con el motivo.
  useEffect(() => {
    configurarSesionHttp({ token: () => prov.token(), alExpirar: (m) => void cerrarSesion(m) })
    return () => configurarSesionHttp({ token: () => null, alExpirar: () => {} })
  }, [prov, cerrarSesion])

  // Cierre de sesión desde otra pestaña.
  useEffect(() => {
    if (estado !== 'autenticado') return
    return prov.alTerminarFuera(() => void cerrarSesion())
  }, [prov, estado, cerrarSesion])

  const iniciarSesion = useCallback(
    async (email: string, password: string) => {
      const token = await prov.iniciar(email.trim(), password)
      let yo: Usuario
      try {
        yo = await api.get<Usuario>('/api/auth/me', undefined, { token })
      } catch (e) {
        await prov.cerrar() // autenticado pero sin perfil/rol en el sistema: no entra
        throw e
      }
      queryClient.clear()
      setUsuario(yo)
      setAviso(null)
      setEstado('autenticado')
      return yo
    },
    [prov, queryClient],
  )

  const obtenerToken = useCallback(() => prov.token(), [prov])

  const valor = useMemo<AuthContexto>(
    () => ({
      modo: prov.modo,
      estado,
      usuario,
      aviso,
      iniciarSesion,
      cerrarSesion,
      puede: (permiso: Permiso) => tienePermiso(usuario, permiso),
      obtenerToken,
    }),
    [prov, estado, usuario, aviso, iniciarSesion, cerrarSesion, obtenerToken],
  )

  return createElement(Contexto.Provider, { value: valor }, children)
}

/** Sesión actual, rol y permisos. Debe usarse dentro de <AuthProvider>. */
export function useAuth(): AuthContexto {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}

/** Usuario autenticado (para componentes que solo se muestran dentro de rutas protegidas). */
export function useUsuario(): Usuario {
  const { usuario } = useAuth()
  if (!usuario) throw new Error('useUsuario requiere una sesión iniciada')
  return usuario
}
