import { jsPDF } from 'jspdf'
import { autoTable, type RowInput, type UserOptions } from 'jspdf-autotable'
import type { Grupo, Informe } from '../../api/types'
import { fmtDec, fmtFechaCorta, fmtNum, fmtPct } from '../../lib/format'
import {
  ENTIDAD,
  NOTA_METODOLOGICA,
  TITULO_INFORME,
  descripcionFiltros,
  descripcionPeriodo,
  filasResumen,
  generadoEn,
} from './contenido'

// Paleta sobria: verde institucional para títulos y encabezados de tabla; grises para el resto.
const VERDE: [number, number, number] = [39, 111, 11]
const GRIS_TEXTO: [number, number, number] = [90, 90, 90]
const GRIS_LINEA: [number, number, number] = [208, 208, 208]
const MARGEN = 15

/** Los tipos de letra estándar de PDF usan WinAnsi: se reemplazan caracteres fuera de ese juego. */
const seguro = (s: string) =>
  s
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[  ]/g, ' ')

type Doc = jsPDF & { lastAutoTable?: { finalY: number } }

/** Celda alineada a la derecha (se usa en los pies de tabla, donde no aplican los estilos de columna). */
const der = (content: string) => ({ content, styles: { halign: 'right' as const } })

function estiloTabla(startY: number): Partial<UserOptions> {
  return {
    startY,
    margin: { left: MARGEN, right: MARGEN, top: 26, bottom: 18 },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, lineColor: GRIS_LINEA, lineWidth: 0.2, textColor: [25, 25, 25] },
    headStyles: { fillColor: VERDE, textColor: 255, fontStyle: 'bold', halign: 'center', valign: 'middle', fontSize: 7.5 },
    footStyles: { fillColor: [242, 242, 242], textColor: [25, 25, 25], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    didParseCell: (d) => {
      if (Array.isArray(d.cell.text)) d.cell.text = d.cell.text.map(seguro)
    },
  }
}

function siguienteY(doc: Doc, espacio = 8) {
  return (doc.lastAutoTable?.finalY ?? 40) + espacio
}

function tituloSeccion(doc: Doc, texto: string, y: number): number {
  const alto = doc.internal.pageSize.getHeight()
  if (y > alto - 45) {
    doc.addPage()
    y = 30
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...VERDE)
  doc.text(seguro(texto), MARGEN, y)
  doc.setTextColor(25, 25, 25)
  return y + 3
}

function tablaGrupos(doc: Doc, y: number, inf: Informe, columna: string, grupos: Grupo[], conCumplimiento: boolean) {
  const cumpl = new Map(inf.cumplimiento.items.map((i) => [i.id, i]))
  const head = [columna, 'Activ.', conCumplimiento ? 'Aprend.' : 'Aprendices', 'Fichas', 'Aprend. por\nactividad', 'Aprend. por\nficha', 'Particip.']
  if (conCumplimiento) head.push('Meta\naprendices', 'Cumpli-\nmiento')
  const body: RowInput[] = grupos.map((g) => {
    const fila = [
      g.nombre,
      fmtNum(g.actividades),
      fmtNum(g.aprendices),
      fmtNum(g.fichas),
      fmtDec(g.promedio_aprendices_actividad),
      fmtDec(g.promedio_aprendices_ficha),
      fmtPct(g.participacion_pct),
    ]
    if (conCumplimiento) {
      const c = cumpl.get(g.id)
      fila.push(c ? fmtNum(c.meta_aprendices) : '—', fmtPct(c?.cumplimiento_aprendices_pct))
    }
    return fila
  })
  const t = inf.totales
  const foot: RowInput = [
    'Total',
    der(fmtNum(t.actividades)),
    der(fmtNum(t.aprendices)),
    der(fmtNum(t.fichas)),
    der(fmtDec(t.promedio_aprendices_actividad)),
    der(fmtDec(t.promedio_aprendices_ficha)),
    der(t.aprendices ? '100 %' : '—'),
  ]
  if (conCumplimiento) {
    foot.push(
      der(inf.cumplimiento.total ? fmtNum(inf.cumplimiento.total.meta_aprendices) : '—'),
      der(fmtPct(inf.cumplimiento.total?.cumplimiento_aprendices_pct)),
    )
  }
  // Ancho útil carta: 185,9 mm. Primera columna amplia; el resto, columnas numéricas iguales.
  const anchoNombre = conCumplimiento ? 46 : 60
  const anchoNum = (185.9 - anchoNombre) / (head.length - 1)
  const numericas = Object.fromEntries(head.slice(1).map((_, i) => [i + 1, { halign: 'right' as const, cellWidth: anchoNum }]))
  autoTable(doc, {
    ...estiloTabla(y),
    head: [head],
    body,
    foot: [foot],
    showFoot: 'lastPage',
    columnStyles: { 0: { cellWidth: anchoNombre }, ...numericas },
  })
}

/** Genera el PDF formal del informe trimestral. Devuelve el documento como ArrayBuffer. */
export function generarPdf(inf: Informe): ArrayBuffer {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'portrait' }) as Doc
  const ancho = doc.internal.pageSize.getWidth()
  doc.setProperties({
    title: `${TITULO_INFORME} ${inf.periodo.etiqueta}`,
    subject: `${ENTIDAD} - ${descripcionPeriodo(inf)}`,
    creator: 'Sistema de Informes de Bienestar al Aprendiz',
  })

  // ---- Portada / bloque de identificación
  doc.setFillColor(...VERDE)
  doc.rect(0, 0, ancho, 4, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...GRIS_TEXTO)
  doc.text(seguro(ENTIDAD.toUpperCase()), MARGEN, 14)
  doc.setFontSize(18)
  doc.setTextColor(25, 25, 25)
  doc.text(seguro(TITULO_INFORME), MARGEN, 23)
  doc.setFontSize(12)
  doc.setTextColor(...VERDE)
  doc.text(seguro(`Periodo ${inf.periodo.etiqueta}`), MARGEN, 30)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...GRIS_TEXTO)
  doc.text(seguro(descripcionPeriodo(inf)), MARGEN, 36)
  doc.text(seguro(`Alcance: ${descripcionFiltros(inf)}`), MARGEN, 41, { maxWidth: ancho - 2 * MARGEN })
  doc.text(seguro(`Fecha de generación: ${generadoEn(inf)}`), MARGEN, 46)
  doc.setDrawColor(...GRIS_LINEA)
  doc.setLineWidth(0.3)
  doc.line(MARGEN, 50, ancho - MARGEN, 50)

  // ---- 1. Resumen
  let y = tituloSeccion(doc, '1. Resumen de resultados', 58)
  autoTable(doc, {
    ...estiloTabla(y),
    head: [['Indicador', 'Valor', `Trimestre anterior${inf.comparativo ? ` (${inf.comparativo.periodo})` : ''}`, 'Variación']],
    body: filasResumen(inf).map((f) => [f.indicador, f.valor, f.anterior, f.variacion]),
    columnStyles: { 0: { cellWidth: 80 }, 1: { halign: 'right', fontStyle: 'bold' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
  })

  if (inf.totales.actividades === 0) {
    y = siguienteY(doc)
    doc.setFontSize(10)
    doc.setTextColor(...GRIS_TEXTO)
    doc.text('No se registraron actividades en el periodo y alcance seleccionados.', MARGEN, y + 4)
  } else {
    // ---- 2-5. Estadísticas
    y = tituloSeccion(doc, '2. Estadísticas por dimensión', siguienteY(doc, 10))
    tablaGrupos(doc, y, inf, 'Dimensión', inf.por_dimension, inf.cumplimiento.disponible)

    y = tituloSeccion(doc, '3. Estadísticas por coordinación', siguienteY(doc, 10))
    tablaGrupos(doc, y, inf, 'Coordinación', inf.por_coordinacion, false)

    y = tituloSeccion(doc, '4. Estadísticas por tipo de actividad', siguienteY(doc, 10))
    tablaGrupos(doc, y, inf, 'Tipo de actividad', inf.por_tipo.filter((g) => g.actividades > 0), false)

    y = tituloSeccion(doc, '5. Población impactada por programa de formación', siguienteY(doc, 10))
    autoTable(doc, {
      ...estiloTabla(y),
      head: [['Programa de formación', 'Nivel', 'Coordinación', 'Activ.', 'Aprendices', 'Fichas', 'Particip.']],
      body: inf.por_programa.map((p) => [
        p.nombre,
        p.nivel,
        p.coordinacion,
        fmtNum(p.actividades),
        fmtNum(p.aprendices),
        fmtNum(p.fichas),
        fmtPct(p.participacion_pct),
      ]),
      columnStyles: { 0: { cellWidth: 52 }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    })

    // ---- 6. Ranking
    y = tituloSeccion(doc, '6. Actividades de mayor impacto', siguienteY(doc, 10))
    autoTable(doc, {
      ...estiloTabla(y),
      head: [['#', 'Actividad', 'Dimensión', 'Fecha', 'Aprendices', 'Fichas']],
      body: inf.ranking.map((r) => [r.posicion, r.nombre, r.dimension, fmtFechaCorta(r.fecha), fmtNum(r.aprendices), fmtNum(r.fichas)]),
      columnStyles: { 0: { halign: 'center', cellWidth: 8 }, 3: { halign: 'center' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    })

    // ---- 7. Detalle consolidado
    y = tituloSeccion(doc, '7. Consolidado de actividades del periodo', siguienteY(doc, 10))
    autoTable(doc, {
      ...estiloTabla(y),
      head: [['Fecha', 'Actividad y objetivo', 'Dimensión / tipo', 'Población impactada (programa: aprendices / fichas)', 'Aprend.', 'Fichas']],
      body: inf.actividades.map((a) => [
        fmtFechaCorta(a.fecha),
        `${a.nombre}\n${a.objetivo}`,
        `${a.dimension}\n${a.tipo_actividad}`,
        a.coberturas.length
          ? a.coberturas.map((c) => `${c.programa}: ${fmtNum(c.aprendices)} / ${fmtNum(c.fichas)}`).join('\n')
          : 'Sin cobertura registrada',
        fmtNum(a.total_aprendices),
        fmtNum(a.total_fichas),
      ]),
      foot: [['', 'Total', '', '', der(fmtNum(inf.totales.aprendices)), der(fmtNum(inf.totales.fichas))]],
      showFoot: 'lastPage',
      styles: { fontSize: 7.5, cellPadding: 1.6, lineColor: GRIS_LINEA, lineWidth: 0.2, textColor: [25, 25, 25], valign: 'top' },
      columnStyles: {
        0: { cellWidth: 17, halign: 'center' },
        1: { cellWidth: 58 },
        2: { cellWidth: 30 },
        3: { cellWidth: 56 },
        4: { halign: 'right' },
        5: { halign: 'right' },
      },
    })
  }

  // ---- Nota metodológica y firmas
  y = tituloSeccion(doc, 'Nota metodológica', siguienteY(doc, 10))
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...GRIS_TEXTO)
  for (const linea of NOTA_METODOLOGICA) {
    const partes = doc.splitTextToSize(seguro(`- ${linea}`), ancho - 2 * MARGEN) as string[]
    doc.text(partes, MARGEN, y + 3)
    y += partes.length * 3.6
  }
  if (y > doc.internal.pageSize.getHeight() - 45) {
    doc.addPage()
    y = 30
  }
  const yFirma = y + 22
  doc.setDrawColor(120, 120, 120)
  doc.line(MARGEN, yFirma, MARGEN + 70, yFirma)
  doc.line(ancho - MARGEN - 70, yFirma, ancho - MARGEN, yFirma)
  doc.setFontSize(8.5)
  doc.setTextColor(25, 25, 25)
  doc.text('Elaboró: Profesional de Bienestar', MARGEN, yFirma + 4.5)
  doc.text('Revisó: Coordinación de Bienestar al Aprendiz', ancho - MARGEN - 70, yFirma + 4.5)

  // ---- Encabezado y pie en todas las páginas
  const total = doc.getNumberOfPages()
  const alto = doc.internal.pageSize.getHeight()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    if (i > 1) {
      doc.setFillColor(...VERDE)
      doc.rect(0, 0, ancho, 2, 'F')
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...GRIS_TEXTO)
      doc.text(seguro(`${ENTIDAD} - ${TITULO_INFORME}`), MARGEN, 12)
      doc.text(seguro(inf.periodo.etiqueta), ancho - MARGEN, 12, { align: 'right' })
      doc.setDrawColor(...GRIS_LINEA)
      doc.line(MARGEN, 15, ancho - MARGEN, 15)
    }
    doc.setDrawColor(...GRIS_LINEA)
    doc.line(MARGEN, alto - 12, ancho - MARGEN, alto - 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...GRIS_TEXTO)
    doc.text(seguro(`Generado automáticamente el ${generadoEn(inf)}`), MARGEN, alto - 7)
    doc.text(`Página ${i} de ${total}`, ancho - MARGEN, alto - 7, { align: 'right' })
  }

  return doc.output('arraybuffer')
}
