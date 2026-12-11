import { clsx } from 'clsx'
import { Plus, Trash2 } from 'lucide-react'
import type { Catalogos } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { fmtNum } from '../../lib/format'
import { nuevaFila, type Errores, type FilaCobertura } from './validacion'

interface Props {
  filas: FilaCobertura[]
  onCambio: (filas: FilaCobertura[]) => void
  catalogos: Catalogos
  errores: Errores
  prefijoId?: string
}

/** HU-02: población impactada por coordinación y programa de formación. */
export function EditorCobertura({ filas, onCambio, catalogos, errores, prefijoId = 'cob' }: Props) {
  const actualizar = (i: number, cambios: Partial<FilaCobertura>) =>
    onCambio(filas.map((f, j) => (j === i ? { ...f, ...cambios } : f)))

  const totalApr = filas.reduce((s, f) => s + (/^\d+$/.test(f.aprendices) ? Number(f.aprendices) : 0), 0)
  const totalFic = filas.reduce((s, f) => s + (/^\d+$/.test(f.fichas) ? Number(f.fichas) : 0), 0)

  const err = (i: number, campo: string) => errores[`coberturas.${i}.${campo}`]

  return (
    <div className="space-y-3">
      {filas.length === 0 && (
        <p className="rounded-md border border-dashed border-gray-300 px-4 py-5 text-center text-sm text-gray-500">
          Aún no se ha registrado población impactada. Puede agregarla ahora o más tarde desde el listado.
        </p>
      )}

      {filas.map((f, i) => {
        const programas = catalogos.programas.filter((p) => String(p.coordinacion_id) === f.coordinacion_id)
        const id = (campo: string) => `${prefijoId}-${i}-${campo}`
        return (
          <fieldset key={f.clave} className="rounded-md border border-gray-200 bg-gray-50/60 p-3">
            <legend className="sr-only">Cobertura {i + 1}</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
              <div className="col-span-2 sm:col-span-4">
                <label htmlFor={id('coord')} className="mb-1 block text-xs font-medium text-gray-600">
                  Coordinación
                </label>
                <select
                  id={id('coord')}
                  className={clsx('input', err(i, 'coordinacion_id') && 'input-error')}
                  value={f.coordinacion_id}
                  onChange={(e) => actualizar(i, { coordinacion_id: e.target.value, programa_id: '' })}
                >
                  <option value="">Seleccione…</option>
                  {catalogos.coordinaciones.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
                {err(i, 'coordinacion_id') && <p className="mt-1 text-xs text-red-600">{err(i, 'coordinacion_id')}</p>}
              </div>
              <div className="col-span-2 sm:col-span-4">
                <label htmlFor={id('prog')} className="mb-1 block text-xs font-medium text-gray-600">
                  Programa de formación
                </label>
                <select
                  id={id('prog')}
                  className={clsx('input', err(i, 'programa_id') && 'input-error')}
                  value={f.programa_id}
                  disabled={!f.coordinacion_id}
                  onChange={(e) => actualizar(i, { programa_id: e.target.value })}
                >
                  <option value="">{f.coordinacion_id ? 'Seleccione…' : 'Elija primero la coordinación'}</option>
                  {programas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.nivel})
                    </option>
                  ))}
                </select>
                {err(i, 'programa_id') && <p className="mt-1 text-xs text-red-600">{err(i, 'programa_id')}</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={id('apr')} className="mb-1 block text-xs font-medium text-gray-600">
                  Aprendices
                </label>
                <input
                  id={id('apr')}
                  inputMode="numeric"
                  className={clsx('input text-right tabular-nums', err(i, 'aprendices') && 'input-error')}
                  value={f.aprendices}
                  placeholder="0"
                  onChange={(e) => actualizar(i, { aprendices: e.target.value.trim() })}
                />
                {err(i, 'aprendices') && <p className="mt-1 text-xs text-red-600">{err(i, 'aprendices')}</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={id('fic')} className="mb-1 block text-xs font-medium text-gray-600">
                  Fichas
                </label>
                <div className="flex gap-1.5">
                  <input
                    id={id('fic')}
                    inputMode="numeric"
                    className={clsx('input text-right tabular-nums', err(i, 'fichas') && 'input-error')}
                    value={f.fichas}
                    placeholder="0"
                    onChange={(e) => actualizar(i, { fichas: e.target.value.trim() })}
                  />
                  <button
                    type="button"
                    onClick={() => onCambio(filas.filter((_, j) => j !== i))}
                    className="shrink-0 rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`Quitar fila ${i + 1}`}
                    title="Quitar fila"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                {err(i, 'fichas') && <p className="mt-1 text-xs text-red-600">{err(i, 'fichas')}</p>}
              </div>
            </div>
            {errores[`coberturas.${i}`] && <p className="mt-2 text-xs text-red-600">{errores[`coberturas.${i}`]}</p>}
          </fieldset>
        )
      })}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button tamano="sm" icono={<Plus className="size-3.5" />} onClick={() => onCambio([...filas, nuevaFila()])}>
          Agregar programa
        </Button>
        {filas.length > 0 && (
          <p className="text-sm text-gray-600">
            Subtotal: <strong className="text-gray-900 tabular-nums">{fmtNum(totalApr)}</strong> aprendices ·{' '}
            <strong className="text-gray-900 tabular-nums">{fmtNum(totalFic)}</strong> fichas
          </p>
        )}
      </div>
    </div>
  )
}
