import { useState } from 'react'
import { useAngosto } from '../../lib/useAngosto'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Grupo } from '../../api/types'
import { fmtCompacto, fmtNum } from '../../lib/format'
import { COLOR_EJE, COLOR_GRID, COLOR_MARCA, COLOR_MARCA_HOVER, COLOR_TEXTO, EJE_TICK, type Metrica } from './tema'
import { TooltipGrupo } from './TooltipGrupo'

interface Props {
  datos: Grupo[]
  metrica: Metrica
  onSeleccionar?: (g: Grupo) => void
  anchoEtiquetas?: number
  pista?: string
  etiquetaAccesible: string
  /** Abrevia la etiqueta del eje (el tooltip conserva el nombre completo). */
  formatoEtiqueta?: (nombre: string) => string
}

/** Barras horizontales de una sola serie (distribución por categoría nominal). */
export function BarrasHorizontales({
  datos,
  metrica,
  onSeleccionar,
  anchoEtiquetas = 200,
  pista,
  etiquetaAccesible,
  formatoEtiqueta = (n) => n,
}: Props) {
  const [activo, setActivo] = useState<number | null>(null)
  const angosto = useAngosto()
  const anchoEje = angosto ? Math.min(anchoEtiquetas, 110) : anchoEtiquetas
  const alto = Math.max(datos.length * 44 + 36, 140)

  return (
    <div role="img" aria-label={etiquetaAccesible} style={{ height: alto }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 48, bottom: 4, left: 4 }} barCategoryGap={10}>
          <CartesianGrid horizontal={false} stroke={COLOR_GRID} />
          <XAxis
            type="number"
            tick={EJE_TICK}
            tickFormatter={fmtCompacto}
            axisLine={{ stroke: COLOR_EJE }}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="nombre"
            width={anchoEje}
            tickLine={false}
            axisLine={{ stroke: COLOR_EJE }}
            tick={{ fill: COLOR_TEXTO, fontSize: 12 }}
            tickFormatter={(v: string) => formatoEtiqueta(v)}
          />
          <Tooltip cursor={{ fill: '#f3f4f6' }} content={(p) => <TooltipGrupo {...p} pista={pista} />} />
          <Bar
            dataKey={metrica}
            maxBarSize={24}
            radius={[0, 4, 4, 0]}
            cursor={onSeleccionar ? 'pointer' : undefined}
            onClick={(d) => onSeleccionar?.((d as unknown as { payload: Grupo }).payload)}
            onMouseEnter={(_, i) => setActivo(i)}
            onMouseLeave={() => setActivo(null)}
            isAnimationActive={false}
          >
            {datos.map((g, i) => (
              <Cell key={g.id} fill={activo === i ? COLOR_MARCA_HOVER : COLOR_MARCA} />
            ))}
            <LabelList dataKey={metrica} position="right" formatter={(v) => fmtNum(Number(v))} fill="#191919" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
