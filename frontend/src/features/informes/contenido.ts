import type { Informe } from '../../api/types'
import { fmtDec, fmtFechaCorta, fmtFechaHora, fmtNum, fmtPct, variacion } from '../../lib/format'

/** Contenido común del informe (lo usan la vista previa, el PDF y el Excel). */

export const TITULO_INFORME = 'Informe trimestral de gestión'
export const ENTIDAD = 'Bienestar al Aprendiz'

export function descripcionPeriodo(inf: Informe): string {
  const p = inf.periodo
  return `${p.nombre} de ${p.anio} · del ${fmtFechaCorta(p.fecha_inicio)} al ${fmtFechaCorta(p.fecha_fin)}`
}

export function descripcionFiltros(inf: Informe): string {
  const f = inf.filtros_aplicados
  const partes = [
    f.dimension && `Dimensión: ${f.dimension}`,
    f.coordinacion && `Coordinación: ${f.coordinacion}`,
    f.tipo_actividad && `Tipo: ${f.tipo_actividad}`,
  ].filter(Boolean)
  return partes.length ? partes.join(' · ') : 'Sin filtros adicionales (toda la institución)'
}

export function generadoEn(inf: Informe): string {
  return fmtFechaHora(inf.generado_en)
}

export function nombreArchivo(inf: Informe, extension: 'pdf' | 'xlsx'): string {
  const f = inf.filtros_aplicados
  const sufijo = [f.dimension, f.coordinacion]
    .filter(Boolean)
    .map((s) =>
      s!
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase(),
    )
    .join('_')
  return `informe-bienestar-${inf.periodo.etiqueta}${sufijo ? `_${sufijo}` : ''}.${extension}`
}

export interface FilaResumen {
  indicador: string
  valor: string
  anterior: string
  variacion: string
}

/** Tabla de resumen: totales del periodo frente al trimestre anterior. */
export function filasResumen(inf: Informe): FilaResumen[] {
  const t = inf.totales
  const c = inf.comparativo
  const fila = (indicador: string, actual: number, anterior: number | undefined): FilaResumen => {
    const v = anterior === undefined ? null : variacion(actual, anterior)
    return {
      indicador,
      valor: fmtNum(actual),
      anterior: anterior === undefined ? '—' : fmtNum(anterior),
      variacion: v === null ? '—' : `${v > 0 ? '+' : ''}${fmtPct(v)}`,
    }
  }
  const cumpl = inf.cumplimiento.total?.cumplimiento_aprendices_pct
  return [
    fila('Total de actividades', t.actividades, c?.actividades),
    fila('Total de aprendices impactados', t.aprendices, c?.aprendices),
    fila('Total de fichas impactadas', t.fichas, c?.fichas),
    { indicador: 'Promedio de aprendices por actividad', valor: fmtDec(t.promedio_aprendices_actividad), anterior: '—', variacion: '—' },
    { indicador: 'Promedio de aprendices por ficha', valor: fmtDec(t.promedio_aprendices_ficha), anterior: '—', variacion: '—' },
    { indicador: 'Programas de formación impactados', valor: fmtNum(t.programas_impactados), anterior: '—', variacion: '—' },
    { indicador: 'Coordinaciones impactadas', valor: fmtNum(t.coordinaciones_impactadas), anterior: '—', variacion: '—' },
    {
      indicador: 'Cumplimiento de la meta de aprendices',
      valor: inf.cumplimiento.disponible ? fmtPct(cumpl) : 'No aplica',
      anterior: '—',
      variacion: '—',
    },
  ]
}

export const NOTA_METODOLOGICA = [
  'Aprendices y fichas corresponden a la suma de la población impactada registrada en cada actividad (participaciones).',
  'Promedio de aprendices por actividad = total de aprendices / total de actividades. Promedio por ficha = total de aprendices / total de fichas.',
  'Participación = aprendices del grupo / total de aprendices del periodo x 100.',
  'Cumplimiento = aprendices logrados / meta trimestral de aprendices x 100 (metas por dimensión).',
  'Con filtro de coordinación solo se suma la población de esa coordinación.',
]
