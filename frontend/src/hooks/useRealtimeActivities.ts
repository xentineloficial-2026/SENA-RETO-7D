import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { RealtimePostgresChangesPayload, SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'
import { API_BASE } from '../api/client'
import { supabase as clienteSupabase } from '../lib/supabase'
import { useAuth } from './useAuth'

/** Tablas cuyos cambios se difunden en tiempo real (sql/003_realtime.sql y backend/app/eventos.py). */
export const TABLAS_SINCRONIZADAS = ['actividades', 'coberturas', 'metas', 'coordinaciones', 'programas_formacion'] as const
export type TablaSincronizada = (typeof TABLAS_SINCRONIZADAS)[number]

export type EstadoTiempoReal = 'desconectado' | 'conectando' | 'en_vivo' | 'reconectando'

export interface CambioDatos {
  tabla: string
  tipo: 'INSERT' | 'UPDATE' | 'DELETE'
  id: number | string | null
  /** Momento del cambio en la base (ISO 8601). */
  en: string
}

/** Consultas de TanStack Query que dependen de cada tabla: listados, KPIs, gráficos, ranking e informes. */
const CONSULTAS_POR_TABLA: Record<TablaSincronizada, readonly string[]> = {
  actividades: ['actividades', 'actividad', 'estadisticas', 'informe', 'periodos'],
  coberturas: ['actividades', 'actividad', 'estadisticas', 'informe'],
  metas: ['metas', 'estadisticas', 'informe'],
  coordinaciones: ['catalogos', 'estadisticas', 'informe'],
  programas_formacion: ['catalogos', 'informe'],
}

export function consultasAfectadas(tabla: string): readonly string[] {
  return (CONSULTAS_POR_TABLA as Record<string, readonly string[]>)[tabla] ?? []
}

/**
 * Agrupa ráfagas de cambios en una sola recarga: guardar una actividad con 4 filas de cobertura
 * genera varios eventos, pero los gráficos se recalculan una vez.
 */
export function crearSincronizador(qc: QueryClient, esperaMs = 250) {
  const pendientes = new Set<string>()
  let temporizador: ReturnType<typeof setTimeout> | null = null

  const vaciar = () => {
    temporizador = null
    const claves = [...pendientes]
    pendientes.clear()
    return Promise.all(claves.map((k) => qc.invalidateQueries({ queryKey: [k] })))
  }

  return {
    registrar(tabla: string) {
      for (const k of consultasAfectadas(tabla)) pendientes.add(k)
      if (pendientes.size && temporizador === null) temporizador = setTimeout(() => void vaciar(), esperaMs)
    },
    vaciar,
    cancelar() {
      if (temporizador !== null) clearTimeout(temporizador)
      temporizador = null
      pendientes.clear()
    },
  }
}

export interface ManejadoresFuente {
  alCambio: (c: CambioDatos) => void
  alEstado: (e: EstadoTiempoReal) => void
}

/** Origen de los eventos de cambio. conectar() devuelve la función que cierra la conexión. */
export interface FuenteEventos {
  conectar(m: ManejadoresFuente): () => void
}

/** Supabase Realtime: postgres_changes sobre las tablas publicadas; RLS filtra lo que recibe cada usuario. */
export function fuenteSupabase(cliente: SupabaseClient, nombreCanal = 'bienestar-cambios'): FuenteEventos {
  return {
    conectar({ alCambio, alEstado }) {
      alEstado('conectando')
      const canal = cliente.channel(nombreCanal)
      const recibir = (p: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        const fila = (p.eventType === 'DELETE' ? p.old : p.new) as Record<string, unknown>
        const id = fila?.id
        alCambio({
          tabla: p.table,
          tipo: p.eventType,
          id: typeof id === 'number' || typeof id === 'string' ? id : null,
          en: p.commit_timestamp,
        })
      }
      for (const tabla of TABLAS_SINCRONIZADAS) {
        canal.on('postgres_changes', { event: '*', schema: 'public', table: tabla }, recibir)
      }
      canal.subscribe((estado) => {
        if (estado === 'SUBSCRIBED') alEstado('en_vivo')
        else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') alEstado('reconectando')
        else if (estado === 'CLOSED') alEstado('desconectado')
      })
      return () => {
        void cliente.removeChannel(canal)
      }
    },
  }
}

type ConstructorEventSource = {
  new (url: string): EventSource
  readonly CLOSED: number
}

/**
 * Modo local: Server-Sent Events de GET /api/eventos (la API publica un evento por cada cambio).
 * EventSource reintenta solo; si el servidor rechaza la conexión (token vencido), se reabre con un token nuevo.
 */
export function fuenteSse(
  obtenerToken: () => Promise<string | null>,
  base: string = API_BASE,
  Impl: ConstructorEventSource = EventSource,
  reintentoMs = 5000,
): FuenteEventos {
  return {
    conectar({ alCambio, alEstado }) {
      let es: EventSource | null = null
      let cerrado = false
      let reintento: ReturnType<typeof setTimeout> | null = null

      const abrir = async () => {
        const token = await obtenerToken().catch(() => null)
        if (cerrado) return
        if (!token) {
          alEstado('desconectado')
          return
        }
        const actual = new Impl(`${base}/api/eventos?token=${encodeURIComponent(token)}`)
        es = actual
        actual.addEventListener('conectado', () => alEstado('en_vivo'))
        actual.addEventListener('cambio', (e) => {
          try {
            const d = JSON.parse((e as MessageEvent<string>).data)
            alCambio({ tabla: d.table, tipo: d.eventType, id: d.id ?? null, en: d.commit_timestamp })
          } catch {
            /* evento mal formado: se ignora */
          }
        })
        actual.onerror = () => {
          alEstado('reconectando')
          if (actual.readyState === Impl.CLOSED && !cerrado) {
            actual.close()
            reintento = setTimeout(() => void abrir(), reintentoMs)
          }
        }
      }

      alEstado('conectando')
      void abrir()
      return () => {
        cerrado = true
        if (reintento !== null) clearTimeout(reintento)
        es?.close()
      }
    },
  }
}

export interface OpcionesTiempoReal {
  habilitado?: boolean
  /** Fuente de eventos explícita (pruebas). Por defecto: Supabase Realtime o SSE según el modo. */
  fuente?: FuenteEventos
  esperaMs?: number
  alCambiar?: (c: CambioDatos) => void
}

/**
 * Mantiene la aplicación sincronizada sin recargar: ante cualquier cambio en actividades, cobertura,
 * metas o catálogos (de este u otro usuario) invalida las consultas afectadas y TanStack Query vuelve a
 * pedir los datos de los gráficos, KPIs, ranking y tablas visibles.
 */
export function useRealtimeActivities({ habilitado = true, fuente, esperaMs = 250, alCambiar }: OpcionesTiempoReal = {}) {
  const { modo, estado: sesion, obtenerToken } = useAuth()
  const qc = useQueryClient()
  const [estado, setEstado] = useState<EstadoTiempoReal>('desconectado')
  const [ultimoCambio, setUltimoCambio] = useState<CambioDatos | null>(null)
  const alCambiarRef = useRef(alCambiar)
  useEffect(() => {
    alCambiarRef.current = alCambiar
  }, [alCambiar])

  const activo = habilitado && sesion === 'autenticado'

  useEffect(() => {
    if (!activo) {
      setEstado('desconectado')
      return
    }
    const origen =
      fuente ?? (modo === 'supabase' && clienteSupabase ? fuenteSupabase(clienteSupabase) : fuenteSse(obtenerToken))
    const sync = crearSincronizador(qc, esperaMs)
    let anterior: EstadoTiempoReal = 'desconectado'
    const desconectar = origen.conectar({
      alEstado: (e) => {
        // Tras una reconexión pudieron perderse eventos: se refresca todo lo sincronizado.
        if (e === 'en_vivo' && anterior === 'reconectando') TABLAS_SINCRONIZADAS.forEach((t) => sync.registrar(t))
        anterior = e
        setEstado(e)
      },
      alCambio: (c) => {
        sync.registrar(c.tabla)
        setUltimoCambio(c)
        alCambiarRef.current?.(c)
      },
    })
    return () => {
      desconectar()
      sync.cancelar()
    }
  }, [activo, modo, fuente, obtenerToken, qc, esperaMs])

  return { estado, ultimoCambio }
}
