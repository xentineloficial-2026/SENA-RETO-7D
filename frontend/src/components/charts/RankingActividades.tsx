import type { ItemRanking } from '../../api/types'
import { fmtFecha, fmtNum } from '../../lib/format'

interface Props {
  datos: ItemRanking[]
  criterio: 'aprendices' | 'fichas'
  onSeleccionar?: (id: number) => void
}

/** Ranking de actividades con barra de datos proporcional al criterio elegido. */
export function RankingActividades({ datos, criterio, onSeleccionar }: Props) {
  const max = Math.max(...datos.map((d) => d[criterio]), 1)
  return (
    <ol className="divide-y divide-gray-100">
      {datos.map((d) => (
        <li key={d.id}>
          <button
            type="button"
            onClick={() => onSeleccionar?.(d.id)}
            className="group flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-gray-50"
          >
            <span className="mt-0.5 w-5 shrink-0 text-right text-xs font-semibold text-gray-400 tabular-nums">{d.posicion}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium text-gray-900 group-hover:text-brand-800">{d.nombre}</span>
                <span className="num text-sm font-semibold text-gray-900">{fmtNum(d[criterio])}</span>
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-gray-100">
                <span
                  className="block h-full rounded-full bg-brand-500"
                  style={{ width: `${(d[criterio] / max) * 100}%` }}
                />
              </span>
              <span className="mt-1 block truncate text-xs text-gray-500">
                {d.dimension} · {d.tipo_actividad} · {fmtFecha(d.fecha)}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}
