import { clsx } from 'clsx'
import { FileDown, FileSpreadsheet, Info } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useCatalogos, useInforme, usePeriodos, type InformeParams } from '../../api/hooks'
import type { Grupo, Informe } from '../../api/types'
import { Encabezado } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Cargando, ErrorCarga } from '../../components/ui/Feedback'
import { Meter } from '../../components/ui/Meter'
import { Segmented } from '../../components/ui/Segmented'
import { useFiltros } from '../../context/FiltrosContext'
import { useAuth } from '../../hooks/useAuth'
import { descargar } from '../../lib/descargar'
import { fmtDec, fmtFecha, fmtNum, fmtPct } from '../../lib/format'
import { TRIMESTRES } from '../../lib/periodos'
import {
  ENTIDAD,
  NOTA_METODOLOGICA,
  TITULO_INFORME,
  descripcionFiltros,
  descripcionPeriodo,
  filasResumen,
  generadoEn,
  nombreArchivo,
} from './contenido'

/** HU-03: informe trimestral automático con exportación a PDF y Excel. */
export function InformesPage() {
  const { puede } = useAuth()
  const { filtros } = useFiltros()
  const { data: per } = usePeriodos()
  const { data: cat } = useCatalogos()
  const [anio, setAnio] = useState<number | null>(filtros.anio)
  const [trimestre, setTrimestre] = useState<number | null>(filtros.trimestre)
  const [dimension, setDimension] = useState<number | null>(filtros.dimension_id)
  const [coordinacion, setCoordinacion] = useState<number | null>(filtros.coordinacion_id)
  const [exportando, setExportando] = useState<'pdf' | 'xlsx' | null>(null)

  // Por defecto, el trimestre en curso.
  useEffect(() => {
    if (per && anio === null) setAnio(per.actual.anio)
    if (per && trimestre === null) setTrimestre(per.actual.trimestre)
  }, [per, anio, trimestre])

  const params: InformeParams | null = useMemo(
    () => (anio && trimestre ? { anio, trimestre, dimension_id: dimension, coordinacion_id: coordinacion } : null),
    [anio, trimestre, dimension, coordinacion],
  )
  const { data: inf, isLoading, error, refetch, isFetching } = useInforme(params)

  async function exportar(formato: 'pdf' | 'xlsx') {
    if (!inf) return
    setExportando(formato)
    try {
      if (formato === 'pdf') {
        const { generarPdf } = await import('./exportarPdf')
        descargar(generarPdf(inf), nombreArchivo(inf, 'pdf'), 'application/pdf')
      } else {
        const { generarExcel } = await import('./exportarExcel')
        descargar(
          await generarExcel(inf),
          nombreArchivo(inf, 'xlsx'),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
      }
      toast.success(`Informe ${inf.periodo.etiqueta} descargado en ${formato === 'pdf' ? 'PDF' : 'Excel'}.`)
    } catch (e) {
      console.error(e)
      toast.error('No se pudo generar el archivo.')
    } finally {
      setExportando(null)
    }
  }

  return (
    <>
      <Encabezado
        titulo="Informes trimestrales"
        descripcion="Seleccione el periodo: el sistema consolida las actividades y calcula las estadísticas automáticamente."
        acciones={
          puede('informes.exportar') && (
            <>
              <Button
                icono={<FileSpreadsheet className="size-4" />}
                onClick={() => exportar('xlsx')}
                disabled={!inf || isFetching}
                cargando={exportando === 'xlsx'}
              >
                Exportar Excel
              </Button>
              <Button
                variante="primario"
                icono={<FileDown className="size-4" />}
                onClick={() => exportar('pdf')}
                disabled={!inf || isFetching}
                cargando={exportando === 'pdf'}
              >
                Exportar PDF
              </Button>
            </>
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-end gap-4 rounded-lg border border-gray-200 bg-white p-3 shadow-xs">
        <div>
          <label htmlFor="inf-anio" className="mb-1 block text-xs font-medium text-gray-500">
            Año
          </label>
          <select id="inf-anio" className="input w-32" value={anio ?? ''} onChange={(e) => setAnio(Number(e.target.value))}>
            {per?.anios.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-gray-500">Trimestre</span>
          <Segmented
            etiqueta="Trimestre del informe"
            tamano="md"
            valor={trimestre ?? 0}
            onCambio={(v) => setTrimestre(v)}
            opciones={TRIMESTRES.map((t) => ({ valor: t.valor, etiqueta: t.corto }))}
          />
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor="inf-dim" className="mb-1 block text-xs font-medium text-gray-500">
            Dimensión (opcional)
          </label>
          <select
            id="inf-dim"
            className="input"
            value={dimension ?? ''}
            onChange={(e) => setDimension(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Todas</option>
            {cat?.dimensiones.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor="inf-coord" className="mb-1 block text-xs font-medium text-gray-500">
            Coordinación (opcional)
          </label>
          <select
            id="inf-coord"
            className="input"
            value={coordinacion ?? ''}
            onChange={(e) => setCoordinacion(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Todas</option>
            {cat?.coordinaciones.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading || !params ? (
        <Cargando texto="Consolidando informe…" />
      ) : error ? (
        <ErrorCarga error={error} onReintentar={refetch} />
      ) : inf ? (
        <div className={clsx('transition-opacity', isFetching && 'opacity-60')}>
          <VistaInforme inf={inf} />
        </div>
      ) : null}
    </>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 break-inside-avoid">
      <h2 className="mb-3 border-b border-gray-200 pb-1.5 text-sm font-semibold tracking-wide text-brand-800 uppercase">
        {titulo}
      </h2>
      {children}
    </section>
  )
}

function TablaGrupos({
  inf,
  columna,
  grupos,
  cumplimiento,
}: {
  inf: Informe
  columna: string
  grupos: Grupo[]
  cumplimiento?: boolean
}) {
  const mapa = new Map(inf.cumplimiento.items.map((i) => [i.id, i]))
  const t = inf.totales
  return (
    <div className="overflow-x-auto rounded-md border border-gray-200">
      <table className="table-base">
        <thead>
          <tr>
            <th>{columna}</th>
            <th className="num">Actividades</th>
            <th className="num">Aprendices</th>
            <th className="num">Fichas</th>
            <th className="num">Aprend./activ.</th>
            <th className="num">Aprend./ficha</th>
            <th className="num">Participación</th>
            {cumplimiento && <th className="min-w-40">Cumplimiento meta</th>}
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <tr key={g.id}>
              <td className="font-medium text-gray-900">{g.nombre}</td>
              <td className="num">{fmtNum(g.actividades)}</td>
              <td className="num">{fmtNum(g.aprendices)}</td>
              <td className="num">{fmtNum(g.fichas)}</td>
              <td className="num">{fmtDec(g.promedio_aprendices_actividad)}</td>
              <td className="num">{fmtDec(g.promedio_aprendices_ficha)}</td>
              <td className="num">{fmtPct(g.participacion_pct)}</td>
              {cumplimiento && (
                <td>
                  {mapa.get(g.id) ? (
                    <Meter pct={mapa.get(g.id)!.cumplimiento_aprendices_pct} etiqueta={`Cumplimiento ${g.nombre}`} />
                  ) : (
                    '—'
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-gray-50 font-semibold">
            <td className="border-t border-gray-200 px-3 py-2.5">Total</td>
            <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.actividades)}</td>
            <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.aprendices)}</td>
            <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.fichas)}</td>
            <td className="num border-t border-gray-200 px-3 py-2.5">{fmtDec(t.promedio_aprendices_actividad)}</td>
            <td className="num border-t border-gray-200 px-3 py-2.5">{fmtDec(t.promedio_aprendices_ficha)}</td>
            <td className="num border-t border-gray-200 px-3 py-2.5">{t.aprendices ? '100 %' : '—'}</td>
            {cumplimiento && (
              <td className="border-t border-gray-200 px-3 py-2.5 text-right">
                {fmtPct(inf.cumplimiento.total?.cumplimiento_aprendices_pct)}
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Vista previa del informe con el mismo contenido que el PDF y el Excel. */
function VistaInforme({ inf }: { inf: Informe }) {
  const t = inf.totales
  return (
    <article className="rounded-lg border border-gray-200 bg-white px-5 py-6 shadow-xs sm:px-10 sm:py-8">
      <header className="border-b-2 border-brand-700 pb-4">
        <p className="text-xs font-semibold tracking-wider text-gray-500 uppercase">{ENTIDAD}</p>
        <h2 className="mt-1 text-2xl font-semibold text-gray-900">{TITULO_INFORME}</h2>
        <p className="mt-1 text-base font-medium text-brand-800">Periodo {inf.periodo.etiqueta}</p>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm text-gray-600 sm:grid-cols-2">
          <div>
            <dt className="inline font-medium text-gray-700">Periodo: </dt>
            <dd className="inline">{descripcionPeriodo(inf)}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-gray-700">Alcance: </dt>
            <dd className="inline">{descripcionFiltros(inf)}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-gray-700">Generado: </dt>
            <dd className="inline">{generadoEn(inf)}</dd>
          </div>
        </dl>
      </header>

      <Seccion titulo="1. Resumen de resultados">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['Actividades', fmtNum(t.actividades)],
            ['Aprendices impactados', fmtNum(t.aprendices)],
            ['Fichas impactadas', fmtNum(t.fichas)],
            ['Aprendices por actividad', fmtDec(t.promedio_aprendices_actividad)],
          ].map(([e, v]) => (
            <div key={e} className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5">
              <p className="text-xs text-gray-500">{e}</p>
              <p className="mt-1 text-xl font-semibold text-gray-900">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 overflow-x-auto rounded-md border border-gray-200">
          <table className="table-base">
            <thead>
              <tr>
                <th>Indicador</th>
                <th className="num">Valor</th>
                <th className="num">Trimestre anterior{inf.comparativo ? ` (${inf.comparativo.periodo})` : ''}</th>
                <th className="num">Variación</th>
              </tr>
            </thead>
            <tbody>
              {filasResumen(inf).map((f) => (
                <tr key={f.indicador}>
                  <td>{f.indicador}</td>
                  <td className="num font-semibold text-gray-900">{f.valor}</td>
                  <td className="num">{f.anterior}</td>
                  <td className="num">{f.variacion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>

      {t.actividades === 0 ? (
        <p className="mt-8 flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-4 py-6 text-sm text-gray-600">
          <Info className="size-4 shrink-0" aria-hidden />
          No se registraron actividades en el periodo y alcance seleccionados. El informe se puede exportar igualmente.
        </p>
      ) : (
        <>
          <Seccion titulo="2. Estadísticas por dimensión">
            <TablaGrupos inf={inf} columna="Dimensión" grupos={inf.por_dimension} cumplimiento={inf.cumplimiento.disponible} />
            {!inf.cumplimiento.disponible && inf.cumplimiento.motivo && (
              <p className="mt-2 text-xs text-gray-500">{inf.cumplimiento.motivo}</p>
            )}
          </Seccion>
          <Seccion titulo="3. Estadísticas por coordinación">
            <TablaGrupos inf={inf} columna="Coordinación" grupos={inf.por_coordinacion} />
          </Seccion>
          <Seccion titulo="4. Estadísticas por tipo de actividad">
            <TablaGrupos inf={inf} columna="Tipo" grupos={inf.por_tipo.filter((g) => g.actividades > 0)} />
          </Seccion>
          <Seccion titulo="5. Población impactada por programa de formación">
            <div className="overflow-x-auto rounded-md border border-gray-200">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Programa</th>
                    <th>Nivel</th>
                    <th>Coordinación</th>
                    <th className="num">Actividades</th>
                    <th className="num">Aprendices</th>
                    <th className="num">Fichas</th>
                    <th className="num">Participación</th>
                  </tr>
                </thead>
                <tbody>
                  {inf.por_programa.map((p) => (
                    <tr key={p.id}>
                      <td className="font-medium text-gray-900">{p.nombre}</td>
                      <td>{p.nivel}</td>
                      <td>{p.coordinacion}</td>
                      <td className="num">{fmtNum(p.actividades)}</td>
                      <td className="num">{fmtNum(p.aprendices)}</td>
                      <td className="num">{fmtNum(p.fichas)}</td>
                      <td className="num">{fmtPct(p.participacion_pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Seccion>
          <Seccion titulo="6. Actividades de mayor impacto">
            <ol className="divide-y divide-gray-100 rounded-md border border-gray-200">
              {inf.ranking.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="w-5 text-right font-semibold text-gray-400 tabular-nums">{r.posicion}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-gray-900">{r.nombre}</span>
                    <span className="text-xs text-gray-500">
                      {r.dimension} · {fmtFecha(r.fecha)}
                    </span>
                  </span>
                  <span className="num font-semibold">{fmtNum(r.aprendices)} aprendices</span>
                </li>
              ))}
            </ol>
          </Seccion>
          <Seccion titulo={`7. Consolidado de actividades del periodo (${inf.actividades.length})`}>
            <div className="overflow-x-auto rounded-md border border-gray-200">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Actividad</th>
                    <th>Dimensión / tipo</th>
                    <th>Población impactada</th>
                    <th className="num">Aprendices</th>
                    <th className="num">Fichas</th>
                  </tr>
                </thead>
                <tbody>
                  {inf.actividades.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap">{fmtFecha(a.fecha)}</td>
                      <td className="min-w-56">
                        <span className="block font-medium text-gray-900">{a.nombre}</span>
                        <span className="text-xs text-gray-500">{a.objetivo}</span>
                      </td>
                      <td className="min-w-40">
                        {a.dimension}
                        <span className="block text-xs text-gray-500">{a.tipo_actividad}</span>
                      </td>
                      <td className="min-w-56 text-xs text-gray-600">
                        {a.coberturas.length ? (
                          <ul className="space-y-0.5">
                            {a.coberturas.map((c) => (
                              <li key={c.id}>
                                {c.programa}:{' '}
                                <span className="tabular-nums">
                                  {fmtNum(c.aprendices)} / {fmtNum(c.fichas)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-amber-700">Sin cobertura registrada</span>
                        )}
                      </td>
                      <td className="num">{fmtNum(a.total_aprendices)}</td>
                      <td className="num">{fmtNum(a.total_fichas)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 font-semibold">
                    <td colSpan={4} className="border-t border-gray-200 px-3 py-2.5">
                      Total
                    </td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.aprendices)}</td>
                    <td className="num border-t border-gray-200 px-3 py-2.5">{fmtNum(t.fichas)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Seccion>
        </>
      )}

      <Seccion titulo="Nota metodológica">
        <ul className="list-disc space-y-1 pl-5 text-xs text-gray-600">
          {NOTA_METODOLOGICA.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Seccion>
    </article>
  )
}
