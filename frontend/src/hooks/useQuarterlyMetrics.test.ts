import { describe, expect, it } from 'vitest'
import type { Estadisticas, Filtros } from '../api/types'
import informe from '../features/informes/__fixtures__/informe-2026-Q2.json'
import vacio from '../features/informes/__fixtures__/informe-vacio.json'
import { etiquetaPeriodo, resumirTrimestre } from './useQuarterlyMetrics'

const base = (inf: typeof informe | typeof vacio): Estadisticas => ({ ...(inf as unknown as Estadisticas), por_trimestre: [] })
const filtros: Filtros = { anio: 2026, trimestre: 2, dimension_id: null, coordinacion_id: null }

describe('useQuarterlyMetrics · resumirTrimestre', () => {
  it('etiqueta el periodo según los filtros', () => {
    expect(etiquetaPeriodo({ anio: 2026, trimestre: 2 })).toBe('2026-Q2')
    expect(etiquetaPeriodo({ anio: 2026, trimestre: null })).toBe('Año 2026')
    expect(etiquetaPeriodo({ anio: null, trimestre: 3 })).toBe('Trimestre 3 (todos los años)')
    expect(etiquetaPeriodo({ anio: null, trimestre: null })).toBe('Todos los periodos')
  })

  it('calcula variaciones contra el periodo anterior y el cumplimiento total', () => {
    const datos = base(informe)
    const r = resumirTrimestre(datos, filtros)
    expect(r.periodo).toBe('2026-Q2')
    expect(r.sinDatos).toBe(false)
    const c = datos.comparativo!
    expect(r.variaciones.aprendices).toBe(Math.round(((datos.totales.aprendices - c.aprendices) / c.aprendices) * 1000) / 10)
    expect(r.cumplimiento.disponible).toBe(datos.cumplimiento.disponible)
    expect(r.cumplimiento.aprendicesPct).toBe(datos.cumplimiento.total?.cumplimiento_aprendices_pct ?? null)
  })

  it('identifica la dimensión líder y las coordinaciones sin cobertura', () => {
    const datos = base(informe)
    const r = resumirTrimestre(datos, filtros)
    const max = Math.max(...datos.por_dimension.map((g) => g.aprendices))
    expect(r.dimensionLider?.aprendices).toBe(max)
    expect(r.coordinacionesSinCobertura).toEqual(datos.por_coordinacion.filter((g) => g.aprendices === 0).map((g) => g.nombre))
  })

  it('periodo sin actividades: sin líder, sin variaciones con base cero', () => {
    const datos = { ...base(vacio), comparativo: { periodo: '2026-Q1', actividades: 0, aprendices: 0, fichas: 0 } }
    const r = resumirTrimestre(datos, filtros)
    expect(r.sinDatos).toBe(true)
    expect(r.dimensionLider).toBeNull()
    expect(r.variaciones).toEqual({ actividades: null, aprendices: null, fichas: null })
  })
})
