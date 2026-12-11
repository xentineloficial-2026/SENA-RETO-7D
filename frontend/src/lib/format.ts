const nf = new Intl.NumberFormat('es-CO')
const nf1 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

export const fmtNum = (n: number) => nf.format(n)
export const fmtDec = (n: number) => nf2.format(n)
export const fmtPct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${nf1.format(n)} %`)

/** Valor compacto para ejes: 1.200 -> 1,2 mil */
export const fmtCompacto = (n: number) =>
  Math.abs(n) >= 10_000 ? new Intl.NumberFormat('es-CO', { notation: 'compact' }).format(n) : nf.format(n)

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "2026-02-04" -> "04 feb 2026" (sin desfases por zona horaria) */
export function fmtFecha(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${String(d).padStart(2, '0')} ${MESES[m - 1]} ${a}`
}

/** "2026-02-04" -> "04/02/2026" */
export function fmtFechaCorta(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function fmtFechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })
}

/** Variación porcentual entre dos valores; null si no hay base de comparación. */
export function variacion(actual: number, anterior: number): number | null {
  if (!anterior) return null
  return Math.round(((actual - anterior) / anterior) * 1000) / 10
}

/** "Coordinación Académica de Industria" -> "Industria" (para ejes de gráficos). */
export const nombreCortoCoordinacion = (n: string) => n.replace(/^Coordinaci[oó]n\s+(Acad[eé]mica\s+)?(de\s+(la\s+)?)?/i, '') || n
