import { describe, expect, it } from 'vitest'
import { aActividadIn, nuevaFila, validarActividad, type FormActividad } from './validacion'

const base: FormActividad = {
  nombre: 'Taller de autocuidado',
  objetivo: 'Promover hábitos de autocuidado en los aprendices.',
  dimension_id: '1',
  tipo_actividad_id: '1',
  fecha: '2026-03-10',
  responsable: '',
  lugar: '',
  coberturas: [nuevaFila({ coordinacion_id: '1', programa_id: '2', aprendices: '30', fichas: '2' })],
}

describe('validarActividad (PA-01 / PA-02 en el cliente)', () => {
  it('acepta un registro completo', () => {
    expect(validarActividad(base)).toEqual({})
  })
  it('exige los cinco campos de la HU-01', () => {
    const e = validarActividad({ ...base, nombre: '', objetivo: '', dimension_id: '', tipo_actividad_id: '', fecha: '' })
    expect(Object.keys(e).sort()).toEqual(['dimension_id', 'fecha', 'nombre', 'objetivo', 'tipo_actividad_id'])
  })
  it('rechaza fechas futuras', () => {
    expect(validarActividad({ ...base, fecha: '2999-01-01' }).fecha).toMatch(/futura/)
  })
  it('valida cantidades de cobertura', () => {
    const fila = (apr: string, fic: string) => [nuevaFila({ coordinacion_id: '1', programa_id: '2', aprendices: apr, fichas: fic })]
    expect(validarActividad({ ...base, coberturas: fila('-3', '1') })['coberturas.0.aprendices']).toBeDefined()
    expect(validarActividad({ ...base, coberturas: fila('2.5', '1') })['coberturas.0.aprendices']).toMatch(/entero/)
    expect(validarActividad({ ...base, coberturas: fila('3', '5') })['coberturas.0.fichas']).toMatch(/superar/)
  })
  it('no permite repetir el programa en la misma actividad', () => {
    const f = nuevaFila({ coordinacion_id: '1', programa_id: '2', aprendices: '5', fichas: '1' })
    const e = validarActividad({ ...base, coberturas: [f, { ...f, clave: 'otra' }] })
    expect(e['coberturas.1.programa_id']).toMatch(/ya fue registrado/)
  })
  it('normaliza espacios y convierte tipos', () => {
    const datos = aActividadIn({ ...base, nombre: '  Taller   de autocuidado ', responsable: '  ' })
    expect(datos.nombre).toBe('Taller de autocuidado')
    expect(datos.responsable).toBeNull()
    expect(datos.coberturas[0]).toEqual({ coordinacion_id: 1, programa_id: 2, aprendices: 30, fichas: 2 })
  })
})
