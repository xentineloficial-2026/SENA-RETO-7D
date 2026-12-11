import type { ActividadIn, CoberturaIn } from '../../api/types'
import { hoyISO } from '../../lib/periodos'

/** Fila editable de cobertura (los valores numéricos se manejan como texto mientras se edita). */
export interface FilaCobertura {
  clave: string
  coordinacion_id: string
  programa_id: string
  aprendices: string
  fichas: string
}

export interface FormActividad {
  nombre: string
  objetivo: string
  dimension_id: string
  tipo_actividad_id: string
  fecha: string
  responsable: string
  lugar: string
  coberturas: FilaCobertura[]
}

export type Errores = Record<string, string>

let contador = 0
export const nuevaFila = (parcial: Partial<FilaCobertura> = {}): FilaCobertura => ({
  clave: `fila-${++contador}`,
  coordinacion_id: '',
  programa_id: '',
  aprendices: '',
  fichas: '',
  ...parcial,
})

const ENTERO = /^\d+$/
const limpio = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Reglas espejo de backend/app/schemas.py para dar retroalimentación inmediata. */
export function validarCoberturas(filas: FilaCobertura[]): Errores {
  const e: Errores = {}
  const programas = new Set<string>()
  filas.forEach((f, i) => {
    const p = `coberturas.${i}`
    if (!f.coordinacion_id) e[`${p}.coordinacion_id`] = 'Seleccione la coordinación.'
    if (!f.programa_id) e[`${p}.programa_id`] = 'Seleccione el programa.'
    else if (programas.has(f.programa_id)) e[`${p}.programa_id`] = 'El programa ya fue registrado en esta actividad.'
    programas.add(f.programa_id)

    const apr = f.aprendices.trim()
    const fic = f.fichas.trim()
    if (!apr) e[`${p}.aprendices`] = 'Obligatorio.'
    else if (!ENTERO.test(apr)) e[`${p}.aprendices`] = 'Debe ser un número entero.'
    else if (Number(apr) < 1) e[`${p}.aprendices`] = 'Debe ser mayor o igual a 1.'
    else if (Number(apr) > 100000) e[`${p}.aprendices`] = 'Máximo 100.000.'

    if (!fic) e[`${p}.fichas`] = 'Obligatorio.'
    else if (!ENTERO.test(fic)) e[`${p}.fichas`] = 'Debe ser un número entero.'
    else if (Number(fic) < 1) e[`${p}.fichas`] = 'Debe ser mayor o igual a 1.'
    else if (Number(fic) > 5000) e[`${p}.fichas`] = 'Máximo 5.000.'

    if (!e[`${p}.aprendices`] && !e[`${p}.fichas`] && Number(fic) > Number(apr)) {
      e[`${p}.fichas`] = 'No puede superar a los aprendices.'
    }
  })
  return e
}

export function validarActividad(f: FormActividad): Errores {
  const e: Errores = {}
  const nombre = limpio(f.nombre)
  const objetivo = limpio(f.objetivo)
  if (!nombre) e.nombre = 'Este campo es obligatorio.'
  else if (nombre.length < 5) e.nombre = 'Debe tener al menos 5 caracteres.'
  else if (nombre.length > 150) e.nombre = 'Debe tener máximo 150 caracteres.'
  if (!objetivo) e.objetivo = 'Este campo es obligatorio.'
  else if (objetivo.length < 10) e.objetivo = 'Debe tener al menos 10 caracteres.'
  else if (objetivo.length > 1000) e.objetivo = 'Debe tener máximo 1000 caracteres.'
  if (!f.dimension_id) e.dimension_id = 'Seleccione una dimensión.'
  if (!f.tipo_actividad_id) e.tipo_actividad_id = 'Seleccione un tipo de actividad.'
  if (!f.fecha) e.fecha = 'Este campo es obligatorio.'
  else if (f.fecha < '2000-01-01') e.fecha = 'La fecha no puede ser anterior al año 2000.'
  else if (f.fecha > hoyISO()) e.fecha = 'La fecha de realización no puede ser futura.'
  if (f.responsable.length > 120) e.responsable = 'Debe tener máximo 120 caracteres.'
  if (f.lugar.length > 120) e.lugar = 'Debe tener máximo 120 caracteres.'
  return { ...e, ...validarCoberturas(f.coberturas) }
}

export const aCoberturasIn = (filas: FilaCobertura[]): CoberturaIn[] =>
  filas.map((f) => ({
    coordinacion_id: Number(f.coordinacion_id),
    programa_id: Number(f.programa_id),
    aprendices: Number(f.aprendices),
    fichas: Number(f.fichas),
  }))

export function aActividadIn(f: FormActividad): ActividadIn {
  return {
    nombre: limpio(f.nombre),
    objetivo: limpio(f.objetivo),
    dimension_id: Number(f.dimension_id),
    tipo_actividad_id: Number(f.tipo_actividad_id),
    fecha: f.fecha,
    responsable: limpio(f.responsable) || null,
    lugar: limpio(f.lugar) || null,
    coberturas: aCoberturasIn(f.coberturas),
  }
}
