import { Pencil, Trash2, Users } from 'lucide-react'
import { useActividad } from '../../api/hooks'
import type { Actividad } from '../../api/types'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Cargando, ErrorCarga } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { fmtFecha, fmtFechaHora, fmtNum } from '../../lib/format'

interface Props {
  id: number | null
  onCerrar: () => void
  onEditar?: (a: Actividad) => void
  onCobertura?: (a: Actividad) => void
  onEliminar?: (a: Actividad) => void
  /** Si el usuario puede modificar la actividad abierta (regla de propiedad por rol). */
  puedeModificar?: (a: Actividad) => boolean
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm text-gray-900">{children}</dd>
    </div>
  )
}

export function DetalleActividad({ id, onCerrar, onEditar, onCobertura, onEliminar, puedeModificar }: Props) {
  const { data: a, isLoading, error, refetch } = useActividad(id)
  const modificable = !!a && (puedeModificar?.(a) ?? true)
  const editar = modificable ? onEditar : undefined
  const cobertura = modificable ? onCobertura : undefined
  const eliminar = modificable ? onEliminar : undefined

  return (
    <Modal
      abierto={id !== null}
      onCerrar={onCerrar}
      ancho="lg"
      titulo={a?.nombre ?? 'Detalle de la actividad'}
      subtitulo={a ? `${a.dimension} · ${a.tipo_actividad}` : undefined}
      pie={
        a && (editar || cobertura || eliminar) ? (
          <>
            {eliminar && (
              <Button variante="fantasma" className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700" icono={<Trash2 className="size-4" />} onClick={() => eliminar(a)}>
                Eliminar
              </Button>
            )}
            {cobertura && (
              <Button icono={<Users className="size-4" />} onClick={() => cobertura(a)}>
                Cobertura
              </Button>
            )}
            {editar && (
              <Button variante="primario" icono={<Pencil className="size-4" />} onClick={() => editar(a)}>
                Editar
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <ErrorCarga error={error} onReintentar={refetch} />
      ) : a ? (
        <div className="space-y-5">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Dato etiqueta="Fecha de realización">{fmtFecha(a.fecha)}</Dato>
            <Dato etiqueta="Periodo">
              <Badge tono="verde">{a.periodo}</Badge>
            </Dato>
            <Dato etiqueta="Tipo de actividad">{a.tipo_actividad}</Dato>
            <Dato etiqueta="Dimensión">{a.dimension}</Dato>
            <Dato etiqueta="Responsable">{a.responsable ?? '—'}</Dato>
            <Dato etiqueta="Lugar">{a.lugar ?? '—'}</Dato>
            <Dato etiqueta="Registrada por">{a.creado_por_nombre ?? 'Carga histórica'}</Dato>
            <Dato etiqueta="Última modificación">{fmtFechaHora(a.actualizado_en)}</Dato>
            <div className="sm:col-span-3">
              <Dato etiqueta="Objetivo">{a.objetivo}</Dato>
            </div>
          </dl>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Población impactada</h3>
            {a.coberturas.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Esta actividad aún no tiene cobertura registrada.
                {cobertura && (
                  <Button tamano="sm" onClick={() => cobertura(a)}>
                    Registrar ahora
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-md border border-gray-200">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Coordinación</th>
                      <th>Programa de formación</th>
                      <th className="num">Aprendices</th>
                      <th className="num">Fichas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.coberturas.map((c) => (
                      <tr key={c.id}>
                        <td>{c.coordinacion}</td>
                        <td>
                          {c.programa} <span className="text-gray-400">({c.nivel})</span>
                        </td>
                        <td className="num">{fmtNum(c.aprendices)}</td>
                        <td className="num">{fmtNum(c.fichas)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-50 font-semibold">
                      <td colSpan={2} className="border-t border-gray-200 px-3 py-2.5">
                        Total
                      </td>
                      <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(a.total_aprendices)}</td>
                      <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(a.total_fichas)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
          <p className="text-xs text-gray-400">
            Registrada el {fmtFechaHora(a.creado_en)} · Última modificación {fmtFechaHora(a.actualizado_en)}
          </p>
        </div>
      ) : null}
    </Modal>
  )
}
