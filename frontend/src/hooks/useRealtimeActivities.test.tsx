// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOMBRES_ROL, PERMISOS_POR_ROL } from '../lib/permisos'
import { AuthProvider, type ProveedorAuth } from './useAuth'
import {
  consultasAfectadas,
  crearSincronizador,
  fuenteSse,
  fuenteSupabase,
  useRealtimeActivities,
  type FuenteEventos,
  type ManejadoresFuente,
} from './useRealtimeActivities'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('consultas afectadas por cada tabla', () => {
  it('un cambio en actividades o cobertura recalcula listados, KPIs, gráficos, ranking e informes', () => {
    for (const tabla of ['actividades', 'coberturas']) {
      expect(consultasAfectadas(tabla)).toEqual(expect.arrayContaining(['actividades', 'estadisticas', 'informe']))
    }
    expect(consultasAfectadas('metas')).toEqual(expect.arrayContaining(['metas', 'estadisticas']))
    expect(consultasAfectadas('coordinaciones')).toContain('catalogos')
    expect(consultasAfectadas('otra')).toEqual([])
  })
})

describe('crearSincronizador', () => {
  it('agrupa una ráfaga de eventos en una sola invalidación por consulta', async () => {
    vi.useFakeTimers()
    const qc = new QueryClient()
    const invalidar = vi.spyOn(qc, 'invalidateQueries')
    const sync = crearSincronizador(qc, 200)
    sync.registrar('actividades')
    sync.registrar('coberturas')
    sync.registrar('coberturas')
    expect(invalidar).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    const claves = invalidar.mock.calls.map(([f]) => (f as { queryKey: string[] }).queryKey[0])
    expect(claves.sort()).toEqual(['actividad', 'actividades', 'estadisticas', 'informe', 'periodos'])
    sync.registrar('metas')
    sync.cancelar()
    await vi.advanceTimersByTimeAsync(500)
    expect(invalidar).toHaveBeenCalledTimes(5)
  })
})

/** EventSource simulado: permite emitir eventos del servidor desde la prueba. */
class EventSourceFalso {
  static readonly CLOSED = 2
  static instancias: EventSourceFalso[] = []
  readyState = 0
  onerror: (() => void) | null = null
  cerrado = false
  private oyentes = new Map<string, Array<(e: MessageEvent) => void>>()
  constructor(public url: string) {
    EventSourceFalso.instancias.push(this)
  }
  addEventListener(tipo: string, fn: (e: MessageEvent) => void) {
    this.oyentes.set(tipo, [...(this.oyentes.get(tipo) ?? []), fn])
  }
  emitir(tipo: string, data: unknown) {
    this.oyentes.get(tipo)?.forEach((fn) => fn(new MessageEvent(tipo, { data: JSON.stringify(data) })))
  }
  fallar(definitivo: boolean) {
    if (definitivo) this.readyState = EventSourceFalso.CLOSED
    this.onerror?.()
  }
  close() {
    this.cerrado = true
  }
}

describe('fuenteSse (modo local)', () => {
  beforeEach(() => {
    EventSourceFalso.instancias = []
  })

  it('se conecta con el token, reporta "en vivo" y entrega los cambios', async () => {
    const m: ManejadoresFuente = { alCambio: vi.fn(), alEstado: vi.fn() }
    const cerrar = fuenteSse(async () => 'tok 1', '', EventSourceFalso as never).conectar(m)
    expect(m.alEstado).toHaveBeenCalledWith('conectando')
    await waitFor(() => expect(EventSourceFalso.instancias).toHaveLength(1))
    const es = EventSourceFalso.instancias[0]
    expect(es.url).toBe('/api/eventos?token=tok%201')
    es.emitir('conectado', {})
    expect(m.alEstado).toHaveBeenLastCalledWith('en_vivo')
    es.emitir('cambio', { table: 'actividades', eventType: 'INSERT', id: 7, commit_timestamp: '2026-05-01T10:00:00Z' })
    expect(m.alCambio).toHaveBeenCalledWith({ tabla: 'actividades', tipo: 'INSERT', id: 7, en: '2026-05-01T10:00:00Z' })
    cerrar()
    expect(es.cerrado).toBe(true)
  })

  it('si el servidor cierra la conexión, reconecta con un token nuevo', async () => {
    vi.useFakeTimers()
    const tokens = ['viejo', 'nuevo']
    const m: ManejadoresFuente = { alCambio: vi.fn(), alEstado: vi.fn() }
    const cerrar = fuenteSse(async () => tokens.shift() ?? null, '', EventSourceFalso as never, 1000).conectar(m)
    await vi.advanceTimersByTimeAsync(0)
    EventSourceFalso.instancias[0].fallar(false) // corte transitorio: el navegador reintenta solo
    expect(m.alEstado).toHaveBeenLastCalledWith('reconectando')
    expect(EventSourceFalso.instancias).toHaveLength(1)
    EventSourceFalso.instancias[0].fallar(true) // rechazo definitivo (p. ej. 401)
    await vi.advanceTimersByTimeAsync(1000)
    expect(EventSourceFalso.instancias).toHaveLength(2)
    expect(EventSourceFalso.instancias[1].url).toContain('token=nuevo')
    cerrar()
  })

  it('sin token no abre la conexión', async () => {
    const m: ManejadoresFuente = { alCambio: vi.fn(), alEstado: vi.fn() }
    fuenteSse(async () => null, '', EventSourceFalso as never).conectar(m)
    await waitFor(() => expect(m.alEstado).toHaveBeenLastCalledWith('desconectado'))
    expect(EventSourceFalso.instancias).toHaveLength(0)
  })
})

describe('fuenteSupabase (Supabase Realtime)', () => {
  it('se suscribe a postgres_changes de cada tabla y traduce los eventos', () => {
    const suscripciones: Array<{ filtro: Record<string, string>; cb: (p: unknown) => void }> = []
    let alSuscribir: (estado: string) => void = () => {}
    const canal = {
      on: vi.fn((_tipo: string, filtro: Record<string, string>, cb: (p: unknown) => void) => {
        suscripciones.push({ filtro, cb })
        return canal
      }),
      subscribe: vi.fn((cb: (estado: string) => void) => {
        alSuscribir = cb
        return canal
      }),
    }
    const cliente = { channel: vi.fn(() => canal), removeChannel: vi.fn(async () => 'ok') }
    const m: ManejadoresFuente = { alCambio: vi.fn(), alEstado: vi.fn() }
    const cerrar = fuenteSupabase(cliente as unknown as SupabaseClient).conectar(m)

    expect(canal.on).toHaveBeenCalledWith('postgres_changes', { event: '*', schema: 'public', table: 'actividades' }, expect.any(Function))
    expect(suscripciones.map((s) => s.filtro.table)).toEqual(['actividades', 'coberturas', 'metas', 'coordinaciones', 'programas_formacion'])
    alSuscribir('SUBSCRIBED')
    expect(m.alEstado).toHaveBeenLastCalledWith('en_vivo')

    suscripciones[0].cb({ table: 'actividades', eventType: 'UPDATE', new: { id: 3 }, old: {}, commit_timestamp: 't1' })
    suscripciones[1].cb({ table: 'coberturas', eventType: 'DELETE', new: {}, old: { id: 9 }, commit_timestamp: 't2' })
    expect(m.alCambio).toHaveBeenNthCalledWith(1, { tabla: 'actividades', tipo: 'UPDATE', id: 3, en: 't1' })
    expect(m.alCambio).toHaveBeenNthCalledWith(2, { tabla: 'coberturas', tipo: 'DELETE', id: 9, en: 't2' })

    alSuscribir('CHANNEL_ERROR')
    expect(m.alEstado).toHaveBeenLastCalledWith('reconectando')
    cerrar()
    expect(cliente.removeChannel).toHaveBeenCalledWith(canal)
  })
})

describe('useRealtimeActivities', () => {
  function fuenteControlada() {
    let manejadores: ManejadoresFuente | null = null
    const desconectar = vi.fn()
    const fuente: FuenteEventos = {
      conectar: vi.fn((m: ManejadoresFuente) => {
        manejadores = m
        return desconectar
      }),
    }
    return { fuente, desconectar, emitir: () => manejadores! }
  }

  function montar(fuente: FuenteEventos, tokenInicial: string | null = 'tok') {
    const qc = new QueryClient()
    const invalidar = vi.spyOn(qc, 'invalidateQueries')
    const prov: ProveedorAuth = {
      modo: 'local',
      restaurar: async () => tokenInicial,
      iniciar: async () => 'tok',
      cerrar: async () => {},
      token: async () => tokenInicial,
      alTerminarFuera: () => () => {},
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: 'u1',
            email: 'c@x.co',
            nombre: 'C',
            rol: 'coordinador',
            rol_nombre: NOMBRES_ROL.coordinador,
            permisos: PERMISOS_POR_ROL.coordinador,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>
        <AuthProvider proveedor={prov}>{children}</AuthProvider>
      </QueryClientProvider>
    )
    const alCambiar = vi.fn()
    return { ...renderHook(() => useRealtimeActivities({ fuente, esperaMs: 10, alCambiar }), { wrapper }), invalidar, alCambiar }
  }

  it('sin sesión no se conecta', async () => {
    const { fuente } = fuenteControlada()
    const { result } = montar(fuente, null)
    await new Promise((r) => setTimeout(r, 20))
    expect(fuente.conectar).not.toHaveBeenCalled()
    expect(result.current.estado).toBe('desconectado')
  })

  it('con sesión se conecta e invalida las consultas afectadas por cada cambio', async () => {
    const f = fuenteControlada()
    const { result, invalidar, alCambiar, unmount } = montar(f.fuente)
    await waitFor(() => expect(f.fuente.conectar).toHaveBeenCalledOnce())
    act(() => f.emitir().alEstado('en_vivo'))
    expect(result.current.estado).toBe('en_vivo')

    const cambio = { tabla: 'coberturas', tipo: 'UPDATE' as const, id: 4, en: '2026-06-01T12:00:00Z' }
    act(() => f.emitir().alCambio(cambio))
    expect(result.current.ultimoCambio).toEqual(cambio)
    expect(alCambiar).toHaveBeenCalledWith(cambio)
    await waitFor(() =>
      expect(invalidar.mock.calls.map(([x]) => (x as { queryKey: string[] }).queryKey[0])).toEqual(
        expect.arrayContaining(['actividades', 'estadisticas', 'informe']),
      ),
    )
    unmount()
    expect(f.desconectar).toHaveBeenCalledOnce()
  })

  it('al reconectarse refresca todo lo sincronizado (pudo perder eventos)', async () => {
    const f = fuenteControlada()
    const { result, invalidar } = montar(f.fuente)
    await waitFor(() => expect(f.fuente.conectar).toHaveBeenCalledOnce())
    act(() => f.emitir().alEstado('en_vivo'))
    act(() => f.emitir().alEstado('reconectando'))
    expect(result.current.estado).toBe('reconectando')
    invalidar.mockClear()
    act(() => f.emitir().alEstado('en_vivo'))
    await waitFor(() =>
      expect(invalidar.mock.calls.map(([x]) => (x as { queryKey: string[] }).queryKey[0])).toEqual(
        expect.arrayContaining(['actividades', 'metas', 'catalogos', 'estadisticas']),
      ),
    )
  })
})
