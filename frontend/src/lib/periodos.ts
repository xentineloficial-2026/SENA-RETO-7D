export const TRIMESTRES = [
  { valor: 1, corto: 'Q1', nombre: 'Q1 · ene – mar' },
  { valor: 2, corto: 'Q2', nombre: 'Q2 · abr – jun' },
  { valor: 3, corto: 'Q3', nombre: 'Q3 · jul – sep' },
  { valor: 4, corto: 'Q4', nombre: 'Q4 · oct – dic' },
] as const

/** Trimestre calendario (1-4) de una fecha ISO "AAAA-MM-DD". */
export function trimestreDe(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const mes = Number(m[2])
  if (mes < 1 || mes > 12) return null
  return Math.floor((mes - 1) / 3) + 1
}

/** Etiqueta del periodo derivado: "2026-Q3" */
export function periodoDe(iso: string): string | null {
  const t = trimestreDe(iso)
  return t ? `${iso.slice(0, 4)}-Q${t}` : null
}

export function hoyISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
