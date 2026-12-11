// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { NOMBRES_ROL, PERMISOS_POR_ROL, type Rol, type Usuario } from '../lib/permisos'
import { AuthProvider, crearProveedorLocal, mensajeErrorSupabase, useAuth, type ProveedorAuth } from './useAuth'

const usuario = (rol: Rol): Usuario => ({
  id: `id-${rol}`,
  email: `${rol}.demo@example.com`,
  nombre: `Usuario ${rol}`,
  rol,
  rol_nombre: NOMBRES_ROL[rol],
  permisos: [...PERMISOS_POR_ROL[rol]],
})

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Proveedor de sesión en memoria: cada token es "tok-<rol>". */
function proveedorFalso(inicial: string | null = null) {
  let token = inicial
  const terminarFuera: Array<() => void> = []
  const prov: ProveedorAuth & { cerradas: number; expulsar(): void } = {
    modo: 'local',
    cerradas: 0,
    restaurar: async () => token,
    iniciar: vi.fn(async (email: string, password: string) => {
      if (password !== 'clave-correcta') throw new Error('Correo o contraseña incorrectos.')
      token = `tok-${email.split('.')[0]}`
      return token
    }),
    cerrar: async () => {
      token = null
      prov.cerradas++
    },
    token: async () => token,
    alTerminarFuera(cb) {
      terminarFuera.push(cb)
      return () => terminarFuera.splice(terminarFuera.indexOf(cb), 1)
    },
    expulsar: () => terminarFuera.forEach((cb) => cb()),
  }
  return prov
}

/** API simulada: /api/auth/me responde según el token; "tok-sinrol" no tiene perfil. */
function apiFalsa() {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const ruta = String(url)
    const auth = new Headers(init?.headers).get('Authorization') ?? ''
    const token = auth.replace('Bearer ', '')
    if (ruta.endsWith('/api/auth/me')) {
      if (!token) return json(401, { detail: 'Inicie sesión para continuar.' })
      if (token === 'tok-vencido') return json(401, { detail: 'La sesión expiró. Inicie sesión de nuevo.' })
      if (token === 'tok-sinrol') return json(403, { detail: 'Su usuario no tiene un rol asignado en el sistema.' })
      return json(200, usuario(token.replace('tok-', '') as Rol))
    }
    if (ruta.includes('/api/actividades')) {
      return token === 'tok-coordinador' ? json(401, { detail: 'La sesión expiró. Inicie sesión de nuevo.' }) : json(200, [])
    }
    return json(404, { detail: 'No encontrado' })
  })
}

function montar(prov: ProveedorAuth) {
  const qc = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <AuthProvider proveedor={prov}>{children}</AuthProvider>
    </QueryClientProvider>
  )
  return { ...renderHook(() => useAuth(), { wrapper }), qc }
}

let fetchMock: ReturnType<typeof apiFalsa>
beforeEach(() => {
  fetchMock = apiFalsa()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('useAuth', () => {
  it('sin sesión guardada queda anónimo y sin permisos', async () => {
    const { result } = montar(proveedorFalso())
    expect(result.current.estado).toBe('cargando')
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
    expect(result.current.usuario).toBeNull()
    expect(result.current.puede('actividades.ver')).toBe(false)
  })

  it('restaura una sesión guardada leyendo el rol desde /api/auth/me', async () => {
    const { result } = montar(proveedorFalso('tok-directivo'))
    await waitFor(() => expect(result.current.estado).toBe('autenticado'))
    expect(result.current.usuario?.rol).toBe('directivo')
    expect(result.current.puede('indicadores.ver')).toBe(true)
    expect(result.current.puede('actividades.crear')).toBe(false)
  })

  it('una sesión guardada pero vencida se descarta con aviso', async () => {
    const prov = proveedorFalso('tok-vencido')
    const { result } = montar(prov)
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
    expect(result.current.aviso).toBe('La sesión expiró. Inicie sesión de nuevo.')
    expect(prov.cerradas).toBe(1)
  })

  it('inicia sesión, expone los permisos del rol y cierra sesión', async () => {
    const prov = proveedorFalso()
    const { result, qc } = montar(prov)
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
    qc.setQueryData(['actividades'], { de: 'otro usuario' })

    let yo: Usuario | undefined
    await act(async () => {
      yo = await result.current.iniciarSesion(' profesional.demo@example.com ', 'clave-correcta')
    })
    expect(prov.iniciar).toHaveBeenCalledWith('profesional.demo@example.com', 'clave-correcta')
    expect(yo?.rol).toBe('profesional')
    expect(result.current.estado).toBe('autenticado')
    expect(result.current.puede('actividades.crear')).toBe(true)
    expect(result.current.puede('dashboard.ver')).toBe(false)
    expect(qc.getQueryData(['actividades'])).toBeUndefined() // no quedan datos del usuario anterior
    expect(await result.current.obtenerToken()).toBe('tok-profesional')

    await act(() => result.current.cerrarSesion())
    expect(result.current.estado).toBe('anonimo')
    expect(result.current.usuario).toBeNull()
    expect(await result.current.obtenerToken()).toBeNull()
  })

  it('credenciales incorrectas: muestra el error y no abre sesión', async () => {
    const { result } = montar(proveedorFalso())
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
    await expect(result.current.iniciarSesion('coordinador.demo@example.com', 'mala')).rejects.toThrow(
      'Correo o contraseña incorrectos.',
    )
    expect(result.current.estado).toBe('anonimo')
  })

  it('un usuario autenticado sin rol en el sistema no entra y su sesión se cierra', async () => {
    const prov = proveedorFalso()
    const { result } = montar(prov)
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
    await expect(result.current.iniciarSesion('sinrol.x@example.com', 'clave-correcta')).rejects.toThrow('rol asignado')
    expect(prov.cerradas).toBe(1)
    expect(result.current.estado).toBe('anonimo')
  })

  it('las peticiones llevan el token y un 401 de la API cierra la sesión con el motivo', async () => {
    const { result } = montar(proveedorFalso('tok-coordinador'))
    await waitFor(() => expect(result.current.estado).toBe('autenticado'))
    await expect(api.get('/api/actividades')).rejects.toThrow('La sesión expiró')
    const [, init] = fetchMock.mock.calls.at(-1)!
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-coordinador')
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
    expect(result.current.aviso).toBe('La sesión expiró. Inicie sesión de nuevo.')
  })

  it('si la sesión termina en otra pestaña, esta también la cierra', async () => {
    const prov = proveedorFalso('tok-profesional')
    const { result } = montar(prov)
    await waitFor(() => expect(result.current.estado).toBe('autenticado'))
    act(() => prov.expulsar())
    await waitFor(() => expect(result.current.estado).toBe('anonimo'))
  })

  it('fuera de AuthProvider avisa del error de uso', () => {
    expect(() => renderHook(() => useAuth())).toThrow('useAuth debe usarse dentro de AuthProvider')
  })
})

describe('proveedor local (login de la API)', () => {
  it('guarda el token emitido por /api/auth/login y lo descarta al vencer', async () => {
    const expira = new Date(Date.now() + 60_000).toISOString()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, { access_token: 'jwt-local', token_type: 'bearer', expira_en: expira, usuario: usuario('coordinador') })),
    )
    const prov = crearProveedorLocal()
    expect(await prov.iniciar('coordinador.demo@example.com', 'x')).toBe('jwt-local')
    expect(await prov.restaurar()).toBe('jwt-local')
    localStorage.setItem('bienestar.sesion', JSON.stringify({ token: 'jwt-local', expira: new Date(Date.now() - 1).toISOString() }))
    expect(await prov.token()).toBeNull()
    expect(localStorage.getItem('bienestar.sesion')).toBeNull()
  })

  it('propaga el mensaje de error de la API', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { detail: 'Correo o contraseña incorrectos.' })))
    await expect(crearProveedorLocal().iniciar('a@b.co', 'x')).rejects.toThrow('Correo o contraseña incorrectos.')
    expect(localStorage.getItem('bienestar.sesion')).toBeNull()
  })

  it('detecta el cierre de sesión hecho en otra pestaña', async () => {
    const cb = vi.fn()
    const quitar = crearProveedorLocal().alTerminarFuera(cb)
    window.dispatchEvent(new StorageEvent('storage', { key: 'bienestar.sesion', newValue: null }))
    expect(cb).toHaveBeenCalledOnce()
    quitar()
    window.dispatchEvent(new StorageEvent('storage', { key: 'bienestar.sesion', newValue: null }))
    expect(cb).toHaveBeenCalledOnce()
  })
})

describe('mensajes de error de Supabase Auth', () => {
  it('traduce los errores conocidos', () => {
    expect(mensajeErrorSupabase({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(
      'Correo o contraseña incorrectos.',
    )
    expect(mensajeErrorSupabase({ code: 'email_not_confirmed' })).toMatch('no ha sido confirmado')
    expect(mensajeErrorSupabase({ status: 429 })).toMatch('Demasiados intentos')
    expect(mensajeErrorSupabase({ name: 'AuthRetryableFetchError' })).toMatch('No hay conexión')
    expect(mensajeErrorSupabase({ message: 'Otro error' })).toBe('Otro error')
  })
})
