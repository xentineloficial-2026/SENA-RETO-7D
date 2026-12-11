import { clsx } from 'clsx'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Eye, Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useActividades, useCatalogos } from '../../api/hooks'
import { FiltrosGlobales } from '../../components/FiltrosGlobales'
import { Encabezado } from '../../components/layout/Layout'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Cargando, ErrorCarga, Vacio } from '../../components/ui/Feedback'
import { useFiltros } from '../../context/FiltrosContext'
import { fmtFecha, fmtNum } from '../../lib/format'
import { useDebounced } from '../../lib/useDebounced'
import { useGestorActividades } from './useGestorActividades'

type Orden = 'fecha' | 'nombre' | 'dimension' | 'tipo_actividad' | 'aprendices' | 'fichas'

const COLUMNAS: { clave: Orden; etiqueta: string; num?: boolean; clase?: string }[] = [
  { clave: 'fecha', etiqueta: 'Fecha', clase: 'w-28' },
  { clave: 'nombre', etiqueta: 'Actividad' },
  { clave: 'dimension', etiqueta: 'Dimensión', clase: 'hidden md:table-cell' },
  { clave: 'tipo_actividad', etiqueta: 'Tipo', clase: 'hidden lg:table-cell' },
  { clave: 'aprendices', etiqueta: 'Aprendices', num: true },
  { clave: 'fichas', etiqueta: 'Fichas', num: true, clase: 'hidden sm:table-cell' },
]

export function ActividadesPage() {
  const { filtros } = useFiltros()
  const { data: cat } = useCatalogos()
  const [texto, setTexto] = useState('')
  const q = useDebounced(texto.trim(), 300)
  const [tipo, setTipo] = useState<number | null>(null)
  const [orden, setOrden] = useState<Orden>('fecha')
  const [direccion, setDireccion] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const gestor = useGestorActividades()

  // Cualquier cambio de criterio vuelve a la primera página.
  useEffect(() => setPage(1), [filtros, q, tipo, orden, direccion, pageSize])

  const { data, isLoading, isFetching, error, refetch } = useActividades({
    ...filtros,
    q,
    tipo_actividad_id: tipo,
    orden,
    direccion,
    page,
    page_size: pageSize,
  })

  const ordenarPor = (c: Orden) => {
    if (c === orden) setDireccion((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setOrden(c)
      setDireccion(c === 'nombre' || c === 'dimension' || c === 'tipo_actividad' ? 'asc' : 'desc')
    }
  }

  const paginas = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1
  const desde = data && data.total ? (page - 1) * pageSize + 1 : 0
  const hasta = data ? Math.min(page * pageSize, data.total) : 0

  return (
    <>
      <Encabezado
        titulo="Actividades"
        descripcion="Registro de actividades (HU-01) y población impactada (HU-02), con historial y buscador."
        acciones={
          gestor.puedeRegistrar && (
            <Button variante="primario" icono={<Plus className="size-4" />} onClick={gestor.nueva}>
              Registrar actividad
            </Button>
          )
        }
      />
      <FiltrosGlobales
        extra={
          <div className="min-w-0 flex-1 basis-40">
            <label htmlFor="f-tipo" className="mb-1 block text-xs font-medium text-gray-500">
              Tipo de actividad
            </label>
            <select
              id="f-tipo"
              className={clsx('input', tipo !== null && 'border-brand-600 bg-brand-50/40')}
              value={tipo ?? ''}
              onChange={(e) => setTipo(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Todos los tipos</option>
              {cat?.tipos_actividad.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <section className="rounded-lg border border-gray-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
            <input
              type="search"
              className="input pr-8 pl-9"
              placeholder="Buscar por nombre, objetivo, programa, lugar…"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              aria-label="Buscar actividades"
            />
            {texto && (
              <button
                type="button"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:text-gray-700"
                onClick={() => setTexto('')}
                aria-label="Limpiar búsqueda"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {data && (
            <p className="text-sm text-gray-600" aria-live="polite">
              <strong className="text-gray-900">{fmtNum(data.totales.actividades)}</strong> actividades ·{' '}
              <strong className="text-gray-900">{fmtNum(data.totales.aprendices)}</strong> aprendices ·{' '}
              <strong className="text-gray-900">{fmtNum(data.totales.fichas)}</strong> fichas
            </p>
          )}
        </div>

        {isLoading ? (
          <Cargando />
        ) : error ? (
          <ErrorCarga error={error} onReintentar={refetch} />
        ) : !data || data.items.length === 0 ? (
          <Vacio
            titulo="No se encontraron actividades"
            descripcion={
              gestor.puedeRegistrar
                ? 'Ajuste la búsqueda o los filtros, o registre una nueva actividad.'
                : 'Ajuste la búsqueda o los filtros.'
            }
            accion={
              gestor.puedeRegistrar && (
                <Button variante="primario" icono={<Plus className="size-4" />} onClick={gestor.nueva}>
                  Registrar actividad
                </Button>
              )
            }
          />
        ) : (
          <div className={clsx('overflow-x-auto transition-opacity', isFetching && 'opacity-60')}>
            <table className="table-base">
              <thead>
                <tr>
                  {COLUMNAS.map((c) => {
                    const activa = orden === c.clave
                    const Icono = activa ? (direccion === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
                    return (
                      <th
                        key={c.clave}
                        className={clsx(c.num && 'num', c.clase)}
                        aria-sort={activa ? (direccion === 'asc' ? 'ascending' : 'descending') : 'none'}
                      >
                        <button
                          type="button"
                          onClick={() => ordenarPor(c.clave)}
                          className={clsx(
                            'inline-flex items-center gap-1 uppercase hover:text-gray-900',
                            activa && 'text-gray-900',
                          )}
                        >
                          {c.etiqueta}
                          <Icono className={clsx('size-3', !activa && 'opacity-40')} aria-hidden />
                        </button>
                      </th>
                    )
                  })}
                  <th className="w-36 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr
                    key={a.id}
                    className="cursor-pointer hover:bg-gray-50"
                    onClick={() => gestor.verDetalle(a.id)}
                  >
                    <td className="whitespace-nowrap">
                      <span className="block text-gray-900">{fmtFecha(a.fecha)}</span>
                      <span className="text-xs text-gray-500">{a.periodo}</span>
                    </td>
                    <td className="max-w-md">
                      <span className="block font-medium text-gray-900">{a.nombre}</span>
                      <span className="line-clamp-1 text-xs text-gray-500">{a.objetivo}</span>
                      <span className="text-xs text-gray-400">
                        Registrada por {a.creado_por_nombre ?? 'carga histórica'}
                      </span>
                    </td>
                    <td className="hidden md:table-cell">{a.dimension}</td>
                    <td className="hidden lg:table-cell">{a.tipo_actividad}</td>
                    <td className="num">
                      {a.coberturas.length ? (
                        fmtNum(a.total_aprendices)
                      ) : (
                        <Badge tono="ambar">Pendiente</Badge>
                      )}
                    </td>
                    <td className="num hidden sm:table-cell">{a.coberturas.length ? fmtNum(a.total_fichas) : '—'}</td>
                    <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex gap-0.5">
                        <AccionIcono etiqueta="Ver detalle" onClick={() => gestor.verDetalle(a.id)}>
                          <Eye className="size-4" />
                        </AccionIcono>
                        {gestor.puedeModificar(a) && (
                          <>
                            <AccionIcono etiqueta="Registrar cobertura" onClick={() => gestor.registrarCobertura(a)}>
                              <Users className="size-4" />
                            </AccionIcono>
                            <AccionIcono etiqueta="Editar" onClick={() => gestor.editar(a)}>
                              <Pencil className="size-4" />
                            </AccionIcono>
                            <AccionIcono etiqueta="Eliminar" peligro onClick={() => gestor.pedirEliminar(a)}>
                              <Trash2 className="size-4" />
                            </AccionIcono>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <label htmlFor="page-size">Filas por página</label>
              <select
                id="page-size"
                className="input w-auto py-1"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
              >
                {[10, 25, 50].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3">
              <span>
                {desde}–{hasta} de {data.total}
              </span>
              <div className="flex gap-1">
                <Button tamano="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1} aria-label="Página anterior">
                  <ChevronLeft className="size-4" />
                </Button>
                <Button tamano="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= paginas} aria-label="Página siguiente">
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>
      {gestor.modales}
    </>
  )
}

function AccionIcono({ etiqueta, onClick, peligro, children }: { etiqueta: string; onClick: () => void; peligro?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={etiqueta}
      aria-label={etiqueta}
      className={clsx(
        'rounded-md p-1.5 text-gray-400 transition-colors',
        peligro ? 'hover:bg-red-50 hover:text-red-600' : 'hover:bg-gray-100 hover:text-gray-800',
      )}
    >
      {children}
    </button>
  )
}
