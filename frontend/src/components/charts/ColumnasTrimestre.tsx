import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { PuntoTrimestre } from '../../api/types'
import { fmtCompacto, fmtNum } from '../../lib/format'
import { COLOR_EJE, COLOR_GRID, COLOR_MARCA, COLOR_MARCA_HOVER, COLOR_TEXTO, COLOR_TEXTO_FUERTE, EJE_TICK, type Metrica } from './tema'
import { TooltipGrupo } from './TooltipGrupo'

interface Props {
  datos: PuntoTrimestre[]
  metrica: Metrica
  onSeleccionar?: (p: PuntoTrimestre) => void
  etiquetaAccesible: string
}

/** Etiqueta del eje en dos líneas ("Q1" / "2025") para que no se superpongan en pantallas angostas. */
function TickPeriodo({ x, y, payload }: { x?: number | string; y?: number | string; payload?: { value: string } }) {
  const [anio, trim] = (payload?.value ?? '').split('-')
  return (
    <g transform={`translate(${x},${y})`}>
      <text textAnchor="middle" fill={COLOR_TEXTO_FUERTE} fontSize={12} dy={12}>
        {trim}
      </text>
      <text textAnchor="middle" fill={COLOR_TEXTO} fontSize={11} dy={26}>
        {anio}
      </text>
    </g>
  )
}

/** Evolución trimestral (serie temporal en columnas, incluye trimestres en cero). */
export function ColumnasTrimestre({ datos, metrica, onSeleccionar, etiquetaAccesible }: Props) {
  const [activo, setActivo] = useState<number | null>(null)
  const muchos = datos.length > 10

  return (
    <div role="img" aria-label={etiquetaAccesible} className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} margin={{ top: 22, right: 8, bottom: 4, left: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={COLOR_GRID} />
          <XAxis
            dataKey="periodo"
            tick={<TickPeriodo />}
            height={36}
            tickLine={false}
            axisLine={{ stroke: COLOR_EJE }}
            interval={muchos ? 'preserveStartEnd' : 0}
          />
          <YAxis tick={EJE_TICK} tickFormatter={fmtCompacto} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: '#f3f4f6' }}
            content={(p) => <TooltipGrupo {...p} pista={onSeleccionar ? 'Clic para filtrar este trimestre' : undefined} />}
          />
          <Bar
            dataKey={metrica}
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            cursor={onSeleccionar ? 'pointer' : undefined}
            onClick={(d) => onSeleccionar?.((d as unknown as { payload: PuntoTrimestre }).payload)}
            onMouseEnter={(_, i) => setActivo(i)}
            onMouseLeave={() => setActivo(null)}
            isAnimationActive={false}
          >
            {datos.map((p, i) => (
              <Cell key={p.periodo} fill={activo === i ? COLOR_MARCA_HOVER : COLOR_MARCA} />
            ))}
            {!muchos && (
              <LabelList dataKey={metrica} position="top" formatter={(v) => fmtNum(Number(v))} fill="#191919" fontSize={12} />
            )}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
