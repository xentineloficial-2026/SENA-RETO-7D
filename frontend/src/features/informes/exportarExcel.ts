import writeXlsxFile, { type Cell, type Row } from 'write-excel-file/universal-single-thread'
import type { Grupo, Informe } from '../../api/types'
import { ENTIDAD, TITULO_INFORME, descripcionFiltros, descripcionPeriodo, filasResumen, generadoEn } from './contenido'

const VERDE = '#276F0B'
const GRIS_CLARO = '#F2F2F2'
const BORDE = '#D0D0D0'

const encabezado = (valor: string): Cell => ({
  value: valor,
  fontWeight: 'bold',
  textColor: '#FFFFFF',
  backgroundColor: VERDE,
  align: 'center',
  alignVertical: 'center',
  wrap: true,
  borderColor: BORDE,
})
const texto = (valor: string | null | undefined, extra: Partial<Exclude<Cell, null | undefined | string | number | boolean | Date>> = {}): Cell => ({
  value: valor ?? '',
  type: String,
  borderColor: BORDE,
  alignVertical: 'top',
  ...extra,
} as Cell)
const entero = (valor: number, negrita = false): Cell => ({
  value: valor,
  type: Number,
  format: '#,##0',
  borderColor: BORDE,
  ...(negrita ? { fontWeight: 'bold', backgroundColor: GRIS_CLARO } : {}),
})
const decimal = (valor: number, negrita = false): Cell => ({
  value: valor,
  type: Number,
  format: '#,##0.00',
  borderColor: BORDE,
  ...(negrita ? { fontWeight: 'bold', backgroundColor: GRIS_CLARO } : {}),
})
/** Porcentaje: se guarda como fracción para que Excel lo trate como número. */
const pct = (valor: number | null | undefined, negrita = false): Cell =>
  valor === null || valor === undefined
    ? texto('—', { align: 'center' })
    : {
        value: Math.round(valor * 10) / 1000,
        type: Number,
        format: '0.0%',
        borderColor: BORDE,
        ...(negrita ? { fontWeight: 'bold', backgroundColor: GRIS_CLARO } : {}),
      }
const fecha = (iso: string): Cell => {
  const [a, m, d] = iso.split('-').map(Number)
  return { value: new Date(Date.UTC(a, m - 1, d)), type: Date, format: 'dd/mm/yyyy', borderColor: BORDE, alignVertical: 'top' }
}
const totalTexto = (valor: string): Cell => ({ value: valor, fontWeight: 'bold', backgroundColor: GRIS_CLARO, borderColor: BORDE })

function cabeceraDocumento(inf: Informe, subtitulo: string, columnas: number): Row[] {
  const span = (value: string, extra: object = {}): Row => [{ value, columnSpan: columnas, ...extra }, ...Array(columnas - 1).fill(null)]
  return [
    span(`${ENTIDAD} · ${TITULO_INFORME}`, { fontWeight: 'bold', fontSize: 14, textColor: VERDE }),
    span(`${subtitulo} · ${descripcionPeriodo(inf)}`, { fontWeight: 'bold' }),
    span(descripcionFiltros(inf), { textColor: '#555555' }),
    span(`Generado: ${generadoEn(inf)}`, { textColor: '#555555' }),
    [],
  ]
}

function hojaGrupos(inf: Informe, titulo: string, nombreCol: string, grupos: Grupo[], conCumplimiento: boolean) {
  const cumpl = new Map(inf.cumplimiento.items.map((i) => [i.id, i]))
  const cab = [nombreCol, 'Actividades', 'Aprendices', 'Fichas', 'Aprendices por actividad', 'Aprendices por ficha', 'Participación']
  if (conCumplimiento) cab.push('Meta aprendices', 'Cumplimiento meta')
  const filas: Row[] = grupos.map((g) => {
    const fila: Row = [
      texto(g.nombre),
      entero(g.actividades),
      entero(g.aprendices),
      entero(g.fichas),
      decimal(g.promedio_aprendices_actividad),
      decimal(g.promedio_aprendices_ficha),
      pct(g.participacion_pct),
    ]
    if (conCumplimiento) {
      const c = cumpl.get(g.id)
      fila.push(c ? entero(c.meta_aprendices) : texto('—', { align: 'center' }), pct(c?.cumplimiento_aprendices_pct))
    }
    return fila
  })
  const t = inf.totales
  const total: Row = [
    totalTexto('Total'),
    entero(t.actividades, true),
    entero(t.aprendices, true),
    entero(t.fichas, true),
    decimal(t.promedio_aprendices_actividad, true),
    decimal(t.promedio_aprendices_ficha, true),
    pct(t.aprendices ? 100 : null, true),
  ]
  if (conCumplimiento) {
    total.push(
      inf.cumplimiento.total ? entero(inf.cumplimiento.total.meta_aprendices, true) : texto('—'),
      pct(inf.cumplimiento.total?.cumplimiento_aprendices_pct, true),
    )
  }
  const data: Row[] = [...cabeceraDocumento(inf, titulo, cab.length), cab.map(encabezado), ...filas, total]
  return {
    sheet: titulo,
    data,
    columns: [{ width: 42 }, ...cab.slice(1).map(() => ({ width: 15 }))],
    stickyRowsCount: 6,
  }
}

/** Construye el libro Excel del informe (7 hojas). Devuelve los bytes del archivo .xlsx. */
export async function generarExcel(inf: Informe): Promise<Blob> {
  const resumen: Row[] = [
    ...cabeceraDocumento(inf, 'Resumen', 4),
    [encabezado('Indicador'), encabezado('Valor'), encabezado(`Trimestre anterior${inf.comparativo ? ` (${inf.comparativo.periodo})` : ''}`), encabezado('Variación')],
    ...filasResumen(inf).map((f) => [texto(f.indicador), texto(f.valor, { align: 'right' }), texto(f.anterior, { align: 'right' }), texto(f.variacion, { align: 'right' })]),
  ]

  const porDimension = hojaGrupos(inf, 'Por dimensión', 'Dimensión', inf.por_dimension, inf.cumplimiento.disponible)
  const porCoordinacion = hojaGrupos(inf, 'Por coordinación', 'Coordinación', inf.por_coordinacion, false)
  const porTipo = hojaGrupos(inf, 'Por tipo', 'Tipo de actividad', inf.por_tipo, false)

  const cabProg = ['Programa de formación', 'Nivel', 'Coordinación', 'Actividades', 'Aprendices', 'Fichas', 'Participación']
  const porPrograma = {
    sheet: 'Por programa',
    data: [
      ...cabeceraDocumento(inf, 'Por programa de formación', cabProg.length),
      cabProg.map(encabezado),
      ...inf.por_programa.map((p) => [
        texto(p.nombre),
        texto(p.nivel),
        texto(p.coordinacion),
        entero(p.actividades),
        entero(p.aprendices),
        entero(p.fichas),
        pct(p.participacion_pct),
      ]),
    ] as Row[],
    columns: [{ width: 44 }, { width: 13 }, { width: 40 }, { width: 13 }, { width: 13 }, { width: 11 }, { width: 14 }],
    stickyRowsCount: 6,
  }

  const cabAct = ['N.°', 'Fecha', 'Periodo', 'Actividad', 'Objetivo', 'Dimensión', 'Tipo', 'Responsable', 'Lugar', 'Aprendices', 'Fichas', 'Programas impactados']
  const actividades = {
    sheet: 'Actividades',
    data: [
      ...cabeceraDocumento(inf, 'Detalle de actividades', cabAct.length),
      cabAct.map(encabezado),
      ...inf.actividades.map((a, i) => [
        entero(i + 1),
        fecha(a.fecha),
        texto(a.periodo),
        texto(a.nombre, { wrap: true }),
        texto(a.objetivo, { wrap: true }),
        texto(a.dimension),
        texto(a.tipo_actividad),
        texto(a.responsable),
        texto(a.lugar),
        entero(a.total_aprendices),
        entero(a.total_fichas),
        texto(a.coberturas.length ? a.coberturas.map((c) => c.programa).join('; ') : 'Sin cobertura registrada', { wrap: true }),
      ]),
      [
        ...Array(8).fill(null),
        totalTexto('Total'),
        entero(inf.totales.aprendices, true),
        entero(inf.totales.fichas, true),
        null,
      ],
    ] as Row[],
    columns: [{ width: 6 }, { width: 12 }, { width: 10 }, { width: 40 }, { width: 55 }, { width: 30 }, { width: 18 }, { width: 20 }, { width: 22 }, { width: 12 }, { width: 10 }, { width: 50 }],
    stickyRowsCount: 6,
  }

  const cabCob = ['Fecha', 'Actividad', 'Dimensión', 'Coordinación', 'Programa de formación', 'Nivel', 'Aprendices', 'Fichas']
  const cobertura = {
    sheet: 'Cobertura detallada',
    data: [
      ...cabeceraDocumento(inf, 'Cobertura por actividad y programa', cabCob.length),
      cabCob.map(encabezado),
      ...inf.actividades.flatMap((a) =>
        a.coberturas.map((c) => [
          fecha(a.fecha),
          texto(a.nombre),
          texto(a.dimension),
          texto(c.coordinacion),
          texto(c.programa),
          texto(c.nivel),
          entero(c.aprendices),
          entero(c.fichas),
        ]),
      ),
      [null, null, null, null, null, totalTexto('Total'), entero(inf.totales.aprendices, true), entero(inf.totales.fichas, true)],
    ] as Row[],
    columns: [{ width: 12 }, { width: 44 }, { width: 30 }, { width: 40 }, { width: 44 }, { width: 13 }, { width: 12 }, { width: 10 }],
    stickyRowsCount: 6,
  }

  return writeXlsxFile(
    [
      { sheet: 'Resumen', data: resumen, columns: [{ width: 42 }, { width: 16 }, { width: 26 }, { width: 14 }] },
      porDimension,
      porCoordinacion,
      porPrograma,
      porTipo,
      actividades,
      cobertura,
    ],
    { fontFamily: 'Calibri', fontSize: 11 },
  ).toBlob()
}
