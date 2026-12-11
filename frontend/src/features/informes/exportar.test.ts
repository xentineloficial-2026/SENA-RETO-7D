// PA-04: la exportación genera archivos PDF y Excel válidos con la información del informe.
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { Informe } from '../../api/types'
import informeQ2 from './__fixtures__/informe-2026-Q2.json'
import informeVacio from './__fixtures__/informe-vacio.json'
import { nombreArchivo } from './contenido'
import { generarExcel } from './exportarExcel'
import { generarPdf } from './exportarPdf'

const inf = informeQ2 as unknown as Informe
const vacio = informeVacio as unknown as Informe

async function leerXlsx(inf: Informe) {
  const blob = await generarExcel(inf)
  const bytes = new Uint8Array(await blob.arrayBuffer())
  expect(strFromU8(bytes.slice(0, 2))).toBe('PK') // un .xlsx es un ZIP
  const zip = unzipSync(bytes)
  const xml = (ruta: string) => strFromU8(zip[ruta])
  return { zip, xml }
}

describe('exportación a Excel', () => {
  it('genera un libro con las 7 hojas del informe', async () => {
    const { xml } = await leerXlsx(inf)
    const workbook = xml('xl/workbook.xml')
    for (const hoja of ['Resumen', 'Por dimensión', 'Por coordinación', 'Por programa', 'Por tipo', 'Actividades', 'Cobertura detallada']) {
      expect(workbook).toContain(`name="${hoja}"`)
    }
  })

  it('incluye cada actividad del periodo y los totales numéricos', async () => {
    const { zip, xml } = await leerXlsx(inf)
    const textos = xml('xl/sharedStrings.xml')
    for (const a of inf.actividades) expect(textos).toContain(a.nombre.replace(/"/g, '&quot;'))
    // La hoja "Actividades" (6.ª) contiene el total de aprendices como número.
    const hojaActividades = Object.keys(zip).find((k) => k.endsWith('sheet6.xml'))!
    expect(xml(hojaActividades)).toContain(`<v>${inf.totales.aprendices}</v>`)
  })

  it('funciona con un periodo sin actividades', async () => {
    const { xml } = await leerXlsx(vacio)
    expect(xml('xl/workbook.xml')).toContain('name="Resumen"')
  })
})

describe('exportación a PDF', () => {
  it('genera un PDF válido con varias páginas numeradas', () => {
    const bytes = new Uint8Array(generarPdf(inf))
    const texto = new TextDecoder('latin1').decode(bytes)
    expect(texto.startsWith('%PDF-')).toBe(true)
    expect(texto.trimEnd().endsWith('%%EOF')).toBe(true)
    const paginas = (texto.match(/\/Type \/Page\b/g) ?? []).length
    expect(paginas).toBeGreaterThanOrEqual(2)
    expect(texto).toContain(`Página 1 de ${paginas}`)
    expect(texto).toContain('Informe trimestral de gesti')
  })

  it('genera el PDF de un periodo sin actividades', () => {
    const texto = new TextDecoder('latin1').decode(new Uint8Array(generarPdf(vacio)))
    expect(texto.startsWith('%PDF-')).toBe(true)
    expect(texto).toContain('No se registraron actividades')
  })
})

describe('nombre de archivo', () => {
  it('incluye periodo y filtros sin tildes ni espacios', () => {
    const conFiltro = { ...inf, filtros_aplicados: { coordinacion: 'Coordinación Académica de Industria' } }
    expect(nombreArchivo(inf, 'pdf')).toBe('informe-bienestar-2026-Q2.pdf')
    expect(nombreArchivo(conFiltro, 'xlsx')).toBe('informe-bienestar-2026-Q2_coordinacion-academica-de-industria.xlsx')
  })
})
