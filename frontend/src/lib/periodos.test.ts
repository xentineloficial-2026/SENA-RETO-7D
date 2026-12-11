import { describe, expect, it } from 'vitest'
import { periodoDe, trimestreDe } from './periodos'
import { fmtFecha, fmtFechaCorta, variacion } from './format'

describe('trimestreDe', () => {
  it('deriva el trimestre calendario de cada mes', () => {
    const esperado = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]
    esperado.forEach((t, i) => expect(trimestreDe(`2026-${String(i + 1).padStart(2, '0')}-15`)).toBe(t))
  })
  it('rechaza fechas mal formadas', () => {
    expect(trimestreDe('2026-13-01')).toBeNull()
    expect(trimestreDe('')).toBeNull()
  })
  it('arma la etiqueta del periodo', () => {
    expect(periodoDe('2025-11-19')).toBe('2025-Q4')
  })
})

describe('formato', () => {
  it('formatea fechas sin desfase de zona horaria', () => {
    expect(fmtFecha('2026-01-01')).toBe('01 ene 2026')
    expect(fmtFechaCorta('2026-12-31')).toBe('31/12/2026')
  })
  it('calcula la variación porcentual', () => {
    expect(variacion(150, 100)).toBe(50)
    expect(variacion(80, 100)).toBe(-20)
    expect(variacion(10, 0)).toBeNull()
  })
})
