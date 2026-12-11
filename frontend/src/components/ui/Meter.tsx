import { CheckCircle2, Clock, AlertTriangle } from 'lucide-react'
import { fmtPct } from '../../lib/format'

/** Estado de cumplimiento: icono + texto, nunca solo color. */
export function estadoCumplimiento(pct: number | null) {
  if (pct === null) return { texto: 'Sin meta', clase: 'text-gray-500', barra: 'bg-gray-300', Icono: Clock }
  if (pct >= 100) return { texto: 'Cumplida', clase: 'text-brand-700', barra: 'bg-brand-600', Icono: CheckCircle2 }
  if (pct >= 70) return { texto: 'En progreso', clase: 'text-amber-700', barra: 'bg-amber-500', Icono: Clock }
  return { texto: 'Rezagada', clase: 'text-red-600', barra: 'bg-red-500', Icono: AlertTriangle }
}

export function Meter({ pct, etiqueta }: { pct: number | null; etiqueta: string }) {
  const e = estadoCumplimiento(pct)
  const ancho = Math.min(pct ?? 0, 100)
  return (
    <div className="min-w-32">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`inline-flex items-center gap-1 font-medium ${e.clase}`}>
          <e.Icono className="size-3.5" aria-hidden />
          {e.texto}
        </span>
        <span className="num font-medium text-gray-900">{fmtPct(pct)}</span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100"
        role="meter"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ancho)}
      >
        <div className={`h-full rounded-full ${e.barra}`} style={{ width: `${ancho}%` }} />
      </div>
    </div>
  )
}
