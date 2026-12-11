import { fmtNum, fmtPct } from '../../lib/format'

interface Datos {
  nombre?: string
  periodo?: string
  actividades: number
  aprendices: number
  fichas: number
  participacion_pct?: number
}

interface Props {
  active?: boolean
  payload?: readonly { payload?: unknown }[]
  pista?: string
}

/** Tooltip común: muestra las tres métricas del elemento bajo el cursor. */
export function TooltipGrupo({ active, payload, pista }: Props) {
  const d = payload?.[0]?.payload as Datos | undefined
  if (!active || !d) return null
  return (
    <div className="max-w-64 rounded-md border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-semibold text-gray-900">{d.nombre ?? d.periodo}</p>
      <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-gray-600">
        <dt>Aprendices</dt>
        <dd className="num font-medium text-gray-900">{fmtNum(d.aprendices)}</dd>
        <dt>Actividades</dt>
        <dd className="num font-medium text-gray-900">{fmtNum(d.actividades)}</dd>
        <dt>Fichas</dt>
        <dd className="num font-medium text-gray-900">{fmtNum(d.fichas)}</dd>
        {d.participacion_pct !== undefined && (
          <>
            <dt>Participación</dt>
            <dd className="num font-medium text-gray-900">{fmtPct(d.participacion_pct)}</dd>
          </>
        )}
      </dl>
      {pista && <p className="mt-1.5 border-t border-gray-100 pt-1.5 text-gray-400">{pista}</p>}
    </div>
  )
}
