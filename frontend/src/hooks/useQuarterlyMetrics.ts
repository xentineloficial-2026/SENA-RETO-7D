import { useEstadisticas } from '../api/hooks'
import type { Estadisticas, Filtros } from '../api/types'
import { variacion } from '../lib/format'

export interface ResumenTrimestral {
  /** "2026-Q2", "Año 2026" o "Todos los periodos", según los filtros. */
  periodo: string
  variaciones: { actividades: number | null; aprendices: number | null; fichas: number | null }
  cumplimiento: {
    disponible: boolean
    motivo: string | null
    aprendicesPct: number | null
    actividadesPct: number | null
  }
  /** Dimensión con más aprendices impactados en el periodo (null si no hay datos). */
  dimensionLider: { nombre: string; aprendices: number } | null
  /** Coordinaciones sin aprendices impactados en el periodo. */
  coordinacionesSinCobertura: string[]
  sinDatos: boolean
}

export function etiquetaPeriodo(f: Pick<Filtros, 'anio' | 'trimestre'>): string {
  if (f.anio && f.trimestre) return `${f.anio}-Q${f.trimestre}`
  if (f.anio) return `Año ${f.anio}`
  if (f.trimestre) return `Trimestre ${f.trimestre} (todos los años)`
  return 'Todos los periodos'
}

/** Indicadores derivados del trimestre seleccionado (función pura: se prueba sin red). */
export function resumirTrimestre(datos: Estadisticas, filtros: Filtros): ResumenTrimestral {
  const t = datos.totales
  const c = datos.comparativo
  const lider = [...datos.por_dimension].sort((a, b) => b.aprendices - a.aprendices)[0]
  return {
    periodo: etiquetaPeriodo(filtros),
    variaciones: {
      actividades: c ? variacion(t.actividades, c.actividades) : null,
      aprendices: c ? variacion(t.aprendices, c.aprendices) : null,
      fichas: c ? variacion(t.fichas, c.fichas) : null,
    },
    cumplimiento: {
      disponible: datos.cumplimiento.disponible,
      motivo: datos.cumplimiento.motivo,
      aprendicesPct: datos.cumplimiento.total?.cumplimiento_aprendices_pct ?? null,
      actividadesPct: datos.cumplimiento.total?.cumplimiento_actividades_pct ?? null,
    },
    dimensionLider: lider && lider.aprendices > 0 ? { nombre: lider.nombre, aprendices: lider.aprendices } : null,
    coordinacionesSinCobertura: datos.por_coordinacion.filter((g) => g.aprendices === 0).map((g) => g.nombre),
    sinDatos: t.actividades === 0,
  }
}

/**
 * Métricas trimestrales que comparten Dashboard (HU-05) e Indicadores (HU-04): KPIs, comparativo con
 * el periodo anterior, cumplimiento de metas, gráficos y ranking. Se recalculan solas cuando
 * useRealtimeActivities recibe un cambio, porque invalida la consulta "estadisticas".
 */
export function useQuarterlyMetrics(filtros: Filtros, { rankingPor = 'aprendices', top = 10 }: { rankingPor?: 'aprendices' | 'fichas'; top?: number } = {}) {
  const consulta = useEstadisticas(filtros, rankingPor, top)
  const datos = consulta.data
  return {
    datos,
    totales: datos?.totales,
    comparativo: datos?.comparativo ?? null,
    resumen: datos ? resumirTrimestre(datos, filtros) : null,
    cargando: consulta.isLoading,
    actualizando: consulta.isFetching && !consulta.isLoading,
    error: consulta.error,
    recargar: consulta.refetch,
    actualizadoEn: consulta.dataUpdatedAt ? new Date(consulta.dataUpdatedAt) : null,
  }
}
