import { clsx } from 'clsx'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { fmtPct } from '../../lib/format'

interface Props {
  etiqueta: string
  valor: string
  icono?: ReactNode
  ayuda?: string
  /** Variación porcentual frente al periodo de comparación. */
  delta?: number | null
  periodoComparado?: string
}

export function KpiTile({ etiqueta, valor, icono, ayuda, delta, periodoComparado }: Props) {
  return (
    <div className="flex flex-col rounded-lg border border-gray-200 bg-white p-4 shadow-xs" title={ayuda} data-kpi={etiqueta}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-gray-600">{etiqueta}</p>
        {icono && <span className="mt-0.5 text-gray-400">{icono}</span>}
      </div>
      <p className="mt-auto pt-2 text-2xl font-semibold text-gray-900" data-testid="kpi-valor">
        {valor}
      </p>
      {delta !== undefined && periodoComparado && (
        <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
          {delta === null ? (
            <>
              <Minus className="size-3.5" aria-hidden /> Sin datos en {periodoComparado}
            </>
          ) : (
            <>
              <span
                className={clsx(
                  'inline-flex items-center gap-0.5 font-medium',
                  delta > 0 ? 'text-brand-700' : delta < 0 ? 'text-red-600' : 'text-gray-600',
                )}
              >
                {delta > 0 ? (
                  <ArrowUpRight className="size-3.5" aria-hidden />
                ) : delta < 0 ? (
                  <ArrowDownRight className="size-3.5" aria-hidden />
                ) : (
                  <Minus className="size-3.5" aria-hidden />
                )}
                {delta > 0 ? '+' : ''}
                {fmtPct(delta)}
              </span>
              vs. {periodoComparado}
            </>
          )}
        </p>
      )}
    </div>
  )
}
