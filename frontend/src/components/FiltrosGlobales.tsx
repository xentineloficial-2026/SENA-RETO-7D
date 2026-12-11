import { FilterX, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { useCatalogos, usePeriodos } from '../api/hooks'
import { useFiltros } from '../context/FiltrosContext'
import { TRIMESTRES } from '../lib/periodos'
import { Button } from './ui/Button'

const aNumero = (v: string) => (v === '' ? null : Number(v))

function Selector({ id, etiqueta, children, valor, onCambio }: {
  id: string
  etiqueta: string
  valor: number | null
  onCambio: (v: number | null) => void
  children: ReactNode
}) {
  return (
    <div className="min-w-0 flex-1 basis-40">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-500">
        {etiqueta}
      </label>
      <select
        id={id}
        className={`input ${valor !== null ? 'border-brand-600 bg-brand-50/40' : ''}`}
        value={valor ?? ''}
        onChange={(e) => onCambio(aNumero(e.target.value))}
      >
        {children}
      </select>
    </div>
  )
}

/** Barra de filtros dinámicos globales (año, trimestre, dimensión, coordinación). */
export function FiltrosGlobales({ extra }: { extra?: ReactNode }) {
  const { filtros, setFiltro, limpiar, activos } = useFiltros()
  const { data: cat } = useCatalogos()
  const { data: per } = usePeriodos()

  return (
    <div className="mb-5 rounded-lg border border-gray-200 bg-white p-3 shadow-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-gray-600 uppercase">
          <SlidersHorizontal className="size-3.5" aria-hidden />
          Filtros
          {activos > 0 && (
            <span className="rounded-full bg-brand-700 px-1.5 py-px text-[10px] font-semibold text-white">{activos}</span>
          )}
        </p>
        {activos > 0 && (
          <Button variante="fantasma" tamano="sm" icono={<FilterX className="size-3.5" />} onClick={limpiar}>
            Limpiar filtros
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Selector id="f-anio" etiqueta="Año" valor={filtros.anio} onCambio={(v) => setFiltro('anio', v)}>
          <option value="">Todos los años</option>
          {per?.anios.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Selector>
        <Selector id="f-trim" etiqueta="Trimestre" valor={filtros.trimestre} onCambio={(v) => setFiltro('trimestre', v)}>
          <option value="">Todos los trimestres</option>
          {TRIMESTRES.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.nombre}
            </option>
          ))}
        </Selector>
        <Selector id="f-dim" etiqueta="Dimensión" valor={filtros.dimension_id} onCambio={(v) => setFiltro('dimension_id', v)}>
          <option value="">Todas las dimensiones</option>
          {cat?.dimensiones.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </Selector>
        <Selector
          id="f-coord"
          etiqueta="Coordinación"
          valor={filtros.coordinacion_id}
          onCambio={(v) => setFiltro('coordinacion_id', v)}
        >
          <option value="">Todas las coordinaciones</option>
          {cat?.coordinaciones.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </Selector>
        {extra}
      </div>
    </div>
  )
}
