import { Activity, Calculator, Layers, Users, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { BarrasHorizontales } from '../../components/charts/BarrasHorizontales'
import { ColumnasTrimestre } from '../../components/charts/ColumnasTrimestre'
import { RankingActividades } from '../../components/charts/RankingActividades'
import { METRICAS, type Metrica } from '../../components/charts/tema'
import { FiltrosGlobales } from '../../components/FiltrosGlobales'
import { Encabezado } from '../../components/layout/Layout'
import { Card } from '../../components/ui/Card'
import { Cargando, ErrorCarga, Vacio } from '../../components/ui/Feedback'
import { KpiTile } from '../../components/ui/KpiTile'
import { Segmented } from '../../components/ui/Segmented'
import { useFiltros } from '../../context/FiltrosContext'
import { useAuth } from '../../hooks/useAuth'
import { useQuarterlyMetrics } from '../../hooks/useQuarterlyMetrics'
import { fmtDec, fmtNum, nombreCortoCoordinacion } from '../../lib/format'
import { useGestorActividades } from '../actividades/useGestorActividades'

/** HU-05: dashboard analítico con filtros dinámicos y gráficos interactivos. */
export function DashboardPage() {
  const { filtros, setFiltro, setFiltros } = useFiltros()
  const [rankingPor, setRankingPor] = useState<'aprendices' | 'fichas'>('aprendices')
  const [metDim, setMetDim] = useState<Metrica>('aprendices')
  const [metTrim, setMetTrim] = useState<Metrica>('aprendices')
  const [metCoord, setMetCoord] = useState<Metrica>('aprendices')
  const { datos: data, resumen, cargando: isLoading, error, recargar: refetch, actualizando: isFetching } =
    useQuarterlyMetrics(filtros, { rankingPor, top: 10 })
  const gestor = useGestorActividades({ soloLectura: true })
  const { puede } = useAuth()
  const verDetalle = puede('actividades.ver') ? gestor.verDetalle : undefined

  const t = data?.totales
  const c = data?.comparativo ?? null
  const v = resumen?.variaciones

  return (
    <>
      <Encabezado
        titulo="Dashboard de gestión"
        descripcion="Resultados de Bienestar al Aprendiz. Haga clic en las barras para filtrar."
      />
      <FiltrosGlobales />

      {isLoading ? (
        <Cargando texto="Calculando indicadores…" />
      ) : error ? (
        <ErrorCarga error={error} onReintentar={refetch} />
      ) : data && t ? (
        <div className={isFetching ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <KpiTile
              etiqueta="Actividades"
              valor={fmtNum(t.actividades)}
              icono={<Activity className="size-4" />}
              delta={c ? v?.actividades : undefined}
              periodoComparado={c?.periodo}
            />
            <KpiTile
              etiqueta="Aprendices impactados"
              valor={fmtNum(t.aprendices)}
              icono={<Users className="size-4" />}
              delta={c ? v?.aprendices : undefined}
              periodoComparado={c?.periodo}
              ayuda="Suma de participaciones registradas en la cobertura de cada actividad."
            />
            <KpiTile
              etiqueta="Fichas impactadas"
              valor={fmtNum(t.fichas)}
              icono={<Layers className="size-4" />}
              delta={c ? v?.fichas : undefined}
              periodoComparado={c?.periodo}
            />
            <KpiTile
              etiqueta="Aprendices por actividad"
              valor={fmtDec(t.promedio_aprendices_actividad)}
              icono={<Calculator className="size-4" />}
              ayuda="Total de aprendices ÷ total de actividades."
            />
            <KpiTile
              etiqueta="Aprendices por ficha"
              valor={fmtDec(t.promedio_aprendices_ficha)}
              icono={<UsersRound className="size-4" />}
              ayuda="Cobertura por ficha: total de aprendices ÷ total de fichas."
            />
          </div>

          {t.actividades === 0 ? (
            <Card className="mt-4">
              <Vacio
                titulo="No hay actividades para los filtros seleccionados"
                descripcion="Cambie el año, el trimestre, la dimensión o la coordinación."
              />
            </Card>
          ) : (
            <>
              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                <Card
                  titulo="Distribución por dimensión"
                  subtitulo="Clic en una barra para filtrar"
                  acciones={<Segmented etiqueta="Métrica" opciones={METRICAS} valor={metDim} onCambio={setMetDim} />}
                >
                  <BarrasHorizontales
                    datos={data.por_dimension}
                    metrica={metDim}
                    onSeleccionar={(g) => setFiltro('dimension_id', g.id)}
                    pista="Clic para filtrar esta dimensión"
                    etiquetaAccesible={`Gráfico de barras: ${metDim} por dimensión`}
                  />
                </Card>
                <Card
                  titulo="Evolución por trimestre"
                  subtitulo="Clic en una columna para filtrar"
                  acciones={<Segmented etiqueta="Métrica" opciones={METRICAS} valor={metTrim} onCambio={setMetTrim} />}
                >
                  <ColumnasTrimestre
                    datos={data.por_trimestre}
                    metrica={metTrim}
                    onSeleccionar={(p) => setFiltros({ anio: p.anio, trimestre: p.trimestre })}
                    etiquetaAccesible={`Gráfico de columnas: ${metTrim} por trimestre`}
                  />
                </Card>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                <Card
                  titulo="Ranking de actividades"
                  subtitulo={verDetalle ? 'Top 10 por impacto · clic para ver el detalle' : 'Top 10 por impacto'}
                  sinPadding
                  acciones={
                    <Segmented
                      etiqueta="Criterio del ranking"
                      opciones={[
                        { valor: 'aprendices', etiqueta: 'Aprendices' },
                        { valor: 'fichas', etiqueta: 'Fichas' },
                      ]}
                      valor={rankingPor}
                      onCambio={setRankingPor}
                    />
                  }
                >
                  <RankingActividades datos={data.ranking} criterio={rankingPor} onSeleccionar={verDetalle} />
                </Card>
                <div className="space-y-4">
                  <Card
                    titulo="Cobertura por coordinación"
                    subtitulo="Clic en una barra para filtrar"
                    acciones={<Segmented etiqueta="Métrica" opciones={METRICAS} valor={metCoord} onCambio={setMetCoord} />}
                  >
                    <BarrasHorizontales
                      datos={data.por_coordinacion}
                      formatoEtiqueta={nombreCortoCoordinacion}
                      metrica={metCoord}
                      anchoEtiquetas={150}
                      onSeleccionar={(g) => setFiltro('coordinacion_id', g.id)}
                      pista="Clic para filtrar esta coordinación"
                      etiquetaAccesible={`Gráfico de barras: ${metCoord} por coordinación`}
                    />
                  </Card>
                  <Card titulo="Actividades por tipo" subtitulo="Número de actividades realizadas">
                    <BarrasHorizontales
                      datos={data.por_tipo.filter((g) => g.actividades > 0)}
                      metrica="actividades"
                      anchoEtiquetas={150}
                      etiquetaAccesible="Gráfico de barras: actividades por tipo"
                    />
                  </Card>
                </div>
              </div>
              <p className="mt-4 text-right text-sm">
                <Link to="/indicadores" className="font-medium text-brand-700 hover:underline">
                  Ver tablas de indicadores y cumplimiento de metas →
                </Link>
              </p>
            </>
          )}
        </div>
      ) : null}
      {gestor.modales}
    </>
  )
}
