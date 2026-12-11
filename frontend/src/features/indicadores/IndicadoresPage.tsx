import { clsx } from 'clsx'
import { ArrowDown, ArrowUp, ArrowUpDown, Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Grupo, ItemCumplimiento, PuntoTrimestre } from '../../api/types'
import { FiltrosGlobales } from '../../components/FiltrosGlobales'
import { Encabezado } from '../../components/layout/Layout'
import { Card } from '../../components/ui/Card'
import { Cargando, ErrorCarga } from '../../components/ui/Feedback'
import { KpiTile } from '../../components/ui/KpiTile'
import { Meter } from '../../components/ui/Meter'
import { Segmented } from '../../components/ui/Segmented'
import { useFiltros } from '../../context/FiltrosContext'
import { useQuarterlyMetrics } from '../../hooks/useQuarterlyMetrics'
import { fmtDec, fmtNum, fmtPct } from '../../lib/format'

type Vista = 'trimestre' | 'dimension' | 'coordinacion'

interface Fila {
  clave: string
  nombre: string
  actividades: number
  aprendices: number
  fichas: number
  promedio_aprendices_actividad: number
  promedio_aprendices_ficha: number
  participacion_pct: number
  cumplimiento?: ItemCumplimiento
  onFiltrar?: () => void
}

type ColOrden = 'nombre' | 'actividades' | 'aprendices' | 'fichas' | 'promedio_aprendices_actividad' | 'promedio_aprendices_ficha' | 'participacion_pct' | 'cumplimiento'

/** HU-04: indicadores de gestión desglosados por trimestre, dimensión y coordinación. */
export function IndicadoresPage() {
  const { filtros, setFiltro, setFiltros } = useFiltros()
  const { datos: data, resumen, cargando: isLoading, error, recargar: refetch, actualizando: isFetching } =
    useQuarterlyMetrics(filtros)
  const [vista, setVista] = useState<Vista>('dimension')
  const [orden, setOrden] = useState<{ col: ColOrden; dir: 'asc' | 'desc' } | null>(null)

  const filas: Fila[] = useMemo(() => {
    if (!data) return []
    const total = data.totales.aprendices
    const cumpl = new Map(data.cumplimiento.items.map((i) => [i.id, i]))
    let base: Fila[]
    if (vista === 'trimestre') {
      base = data.por_trimestre.map((p: PuntoTrimestre) => ({
        clave: p.periodo,
        nombre: p.periodo,
        actividades: p.actividades,
        aprendices: p.aprendices,
        fichas: p.fichas,
        promedio_aprendices_actividad: p.promedio_aprendices_actividad,
        promedio_aprendices_ficha: p.promedio_aprendices_ficha,
        participacion_pct: total ? Math.round((p.aprendices * 1000) / total) / 10 : 0,
        onFiltrar: () => setFiltros({ anio: p.anio, trimestre: p.trimestre }),
      }))
    } else {
      const grupos: Grupo[] = vista === 'dimension' ? data.por_dimension : data.por_coordinacion
      base = grupos.map((g) => ({
        ...g,
        clave: String(g.id),
        cumplimiento: vista === 'dimension' ? cumpl.get(g.id) : undefined,
        onFiltrar: () => setFiltro(vista === 'dimension' ? 'dimension_id' : 'coordinacion_id', g.id),
      }))
    }
    if (!orden) return base
    const val = (f: Fila) =>
      orden.col === 'cumplimiento' ? (f.cumplimiento?.cumplimiento_aprendices_pct ?? -1) : f[orden.col]
    return [...base].sort((a, b) => {
      const va = val(a)
      const vb = val(b)
      const r = typeof va === 'string' ? va.localeCompare(String(vb)) : (va as number) - (vb as number)
      return orden.dir === 'asc' ? r : -r
    })
  }, [data, vista, orden, setFiltro, setFiltros])

  const t = data?.totales
  const cumplimientoTotal = resumen?.cumplimiento.aprendicesPct ?? null
  const mostrarCumplimiento = vista === 'dimension' && data?.cumplimiento.disponible

  const columnas: { col: ColOrden; etiqueta: string; titulo?: string }[] = [
    { col: 'nombre', etiqueta: vista === 'trimestre' ? 'Trimestre' : vista === 'dimension' ? 'Dimensión' : 'Coordinación' },
    { col: 'actividades', etiqueta: 'Actividades' },
    { col: 'aprendices', etiqueta: 'Aprendices' },
    { col: 'fichas', etiqueta: 'Fichas' },
    { col: 'promedio_aprendices_actividad', etiqueta: 'Aprend./actividad', titulo: 'Promedio de aprendices por actividad' },
    { col: 'promedio_aprendices_ficha', etiqueta: 'Aprend./ficha', titulo: 'Cobertura por ficha: aprendices ÷ fichas' },
    { col: 'participacion_pct', etiqueta: 'Participación', titulo: 'Porcentaje del total de aprendices del periodo' },
    ...(mostrarCumplimiento ? [{ col: 'cumplimiento' as const, etiqueta: 'Cumplimiento meta', titulo: 'Aprendices logrados ÷ meta de aprendices' }] : []),
  ]

  const ordenar = (col: ColOrden) =>
    setOrden((o) => (o?.col === col ? { col, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: col === 'nombre' ? 'asc' : 'desc' }))

  return (
    <>
      <Encabezado
        titulo="Indicadores de gestión"
        descripcion="Indicadores clave por trimestre, dimensión y coordinación para la toma de decisiones."
      />
      <FiltrosGlobales />
      {isLoading ? (
        <Cargando texto="Calculando indicadores…" />
      ) : error ? (
        <ErrorCarga error={error} onReintentar={refetch} />
      ) : data && t ? (
        <div className={clsx('space-y-4 transition-opacity', isFetching && 'opacity-70')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <KpiTile etiqueta="Actividades" valor={fmtNum(t.actividades)} />
            <KpiTile etiqueta="Aprendices" valor={fmtNum(t.aprendices)} />
            <KpiTile etiqueta="Fichas" valor={fmtNum(t.fichas)} />
            <KpiTile etiqueta="Aprendices por actividad" valor={fmtDec(t.promedio_aprendices_actividad)} />
            <KpiTile etiqueta="Aprendices por ficha" valor={fmtDec(t.promedio_aprendices_ficha)} />
            <KpiTile
              etiqueta="Cumplimiento de metas"
              valor={data.cumplimiento.disponible ? fmtPct(cumplimientoTotal) : '—'}
              ayuda={data.cumplimiento.motivo ?? 'Aprendices logrados ÷ meta de aprendices del periodo.'}
            />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
            <span>
              Programas impactados: <strong className="text-gray-900">{t.programas_impactados}</strong>
            </span>
            <span>
              Coordinaciones impactadas: <strong className="text-gray-900">{t.coordinaciones_impactadas}</strong>
            </span>
            <span>
              Dimensiones atendidas: <strong className="text-gray-900">{t.dimensiones_atendidas}</strong>
            </span>
            <span>
              Actividades sin cobertura registrada:{' '}
              <strong className={t.actividades_sin_cobertura ? 'text-amber-700' : 'text-gray-900'}>
                {t.actividades_sin_cobertura}
              </strong>
            </span>
          </div>

          <Card
            titulo="Indicadores desglosados"
            subtitulo="Clic en el encabezado para ordenar · clic en una fila para filtrar todo el sistema por ese valor"
            sinPadding
            acciones={
              <Segmented
                etiqueta="Desglose"
                tamano="md"
                valor={vista}
                onCambio={(v) => {
                  setVista(v)
                  setOrden(null)
                }}
                opciones={[
                  { valor: 'trimestre', etiqueta: 'Por trimestre' },
                  { valor: 'dimension', etiqueta: 'Por dimensión' },
                  { valor: 'coordinacion', etiqueta: 'Por coordinación' },
                ]}
              />
            }
          >
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    {columnas.map((c, i) => {
                      const activa = orden?.col === c.col
                      const Icono = activa ? (orden!.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
                      return (
                        <th key={c.col} className={i > 0 ? 'num' : ''} title={c.titulo}>
                          <button
                            type="button"
                            onClick={() => ordenar(c.col)}
                            className={clsx('inline-flex items-center gap-1 uppercase hover:text-gray-900', activa && 'text-gray-900')}
                          >
                            {c.etiqueta}
                            <Icono className={clsx('size-3', !activa && 'opacity-40')} aria-hidden />
                          </button>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.clave} className="cursor-pointer hover:bg-gray-50" onClick={f.onFiltrar} title="Filtrar por este valor">
                      <td className="font-medium text-gray-900">{f.nombre}</td>
                      <td className="num">{fmtNum(f.actividades)}</td>
                      <td className="num">{fmtNum(f.aprendices)}</td>
                      <td className="num">{fmtNum(f.fichas)}</td>
                      <td className="num">{fmtDec(f.promedio_aprendices_actividad)}</td>
                      <td className="num">{fmtDec(f.promedio_aprendices_ficha)}</td>
                      <td className="num">{fmtPct(f.participacion_pct)}</td>
                      {mostrarCumplimiento && (
                        <td className="min-w-44">
                          {f.cumplimiento ? (
                            <div>
                              <Meter pct={f.cumplimiento.cumplimiento_aprendices_pct} etiqueta={`Cumplimiento ${f.nombre}`} />
                              <p className="mt-1 text-right text-xs text-gray-500 tabular-nums">
                                {fmtNum(f.cumplimiento.aprendices)} / {fmtNum(f.cumplimiento.meta_aprendices)} aprendices
                              </p>
                            </div>
                          ) : (
                            <span className="block text-right text-gray-400">Sin meta</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 font-semibold text-gray-900">
                    <td className="border-t border-gray-200 px-3 py-2.5">Total</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.actividades)}</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.aprendices)}</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.fichas)}</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtDec(t.promedio_aprendices_actividad)}</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtDec(t.promedio_aprendices_ficha)}</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{t.aprendices ? '100 %' : '—'}</td>
                    {mostrarCumplimiento && (
                      <td className="num border-t border-gray-200 px-3 py-2.5">{fmtPct(cumplimientoTotal)}</td>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
            {vista === 'coordinacion' && (
              <p className="flex items-start gap-1.5 border-t border-gray-100 px-4 py-2.5 text-xs text-gray-500">
                <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                Una actividad puede impactar varias coordinaciones; por eso la suma de actividades por coordinación puede
                superar el total de actividades. Aprendices y fichas sí suman el total.
              </p>
            )}
            {vista === 'dimension' && !data.cumplimiento.disponible && data.cumplimiento.motivo && (
              <p className="flex items-start gap-1.5 border-t border-gray-100 px-4 py-2.5 text-xs text-gray-500">
                <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                {data.cumplimiento.motivo}
              </p>
            )}
          </Card>

          {data.cumplimiento.disponible && (
            <Card
              titulo="Cumplimiento de metas por dimensión"
              subtitulo="Actividades y aprendices logrados frente a la meta del periodo"
              acciones={
                <Link to="/configuracion" className="text-sm font-medium text-brand-700 hover:underline">
                  Editar metas
                </Link>
              }
            >
              <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
                {data.cumplimiento.items.map((i) => (
                  <div key={i.id}>
                    <p className="mb-2 text-sm font-medium text-gray-900">{i.nombre}</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Meter pct={i.cumplimiento_actividades_pct} etiqueta={`Actividades ${i.nombre}`} />
                        <p className="mt-1 text-xs text-gray-500 tabular-nums">
                          {fmtNum(i.actividades)} de {fmtNum(i.meta_actividades)} actividades
                        </p>
                      </div>
                      <div>
                        <Meter pct={i.cumplimiento_aprendices_pct} etiqueta={`Aprendices ${i.nombre}`} />
                        <p className="mt-1 text-xs text-gray-500 tabular-nums">
                          {fmtNum(i.aprendices)} de {fmtNum(i.meta_aprendices)} aprendices
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      ) : null}
    </>
  )
}
