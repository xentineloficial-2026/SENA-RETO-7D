import { clsx } from 'clsx'

interface Opcion<T extends string | number> {
  valor: T
  etiqueta: string
}

interface Props<T extends string | number> {
  opciones: Opcion<T>[]
  valor: T
  onCambio: (v: T) => void
  etiqueta: string
  tamano?: 'sm' | 'md'
}

/** Control segmentado (botones de opción exclusiva). */
export function Segmented<T extends string | number>({ opciones, valor, onCambio, etiqueta, tamano = 'sm' }: Props<T>) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="inline-flex max-w-full overflow-x-auto rounded-md border border-gray-200 bg-gray-50 p-0.5">
      {opciones.map((o) => {
        const activo = o.valor === valor
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onCambio(o.valor)}
            className={clsx(
              'shrink-0 rounded font-medium whitespace-nowrap transition-colors',
              tamano === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
              activo ? 'bg-white text-gray-900 shadow-xs ring-1 ring-gray-200' : 'text-gray-500 hover:text-gray-800',
            )}
          >
            {o.etiqueta}
          </button>
        )
      })}
    </div>
  )
}
