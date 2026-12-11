import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type {
  Actividad,
  ActividadIn,
  ActividadesPagina,
  Catalogos,
  CoberturaIn,
  Estadisticas,
  Filtros,
  Informe,
  ItemCatalogo,
  Meta,
  Periodos,
  Programa,
} from './types'

export function useCatalogos() {
  return useQuery({ queryKey: ['catalogos'], queryFn: () => api.get<Catalogos>('/api/catalogos'), staleTime: 5 * 60_000 })
}

export function usePeriodos() {
  return useQuery({ queryKey: ['periodos'], queryFn: () => api.get<Periodos>('/api/periodos') })
}

export function useEstadisticas(filtros: Filtros, rankingPor: 'aprendices' | 'fichas' = 'aprendices', top = 10) {
  return useQuery({
    queryKey: ['estadisticas', filtros, rankingPor, top],
    queryFn: () => api.get<Estadisticas>('/api/estadisticas', { ...filtros, ranking_por: rankingPor, top }),
    placeholderData: keepPreviousData,
  })
}

export interface ListadoParams extends Filtros {
  q?: string
  tipo_actividad_id?: number | null
  orden?: string
  direccion?: 'asc' | 'desc'
  page?: number
  page_size?: number
}

export function useActividades(params: ListadoParams) {
  return useQuery({
    queryKey: ['actividades', params],
    queryFn: () => api.get<ActividadesPagina>('/api/actividades', { ...params }),
    placeholderData: keepPreviousData,
  })
}

export function useActividad(id: number | null) {
  return useQuery({
    queryKey: ['actividad', id],
    queryFn: () => api.get<Actividad>(`/api/actividades/${id}`),
    enabled: id !== null,
  })
}

export interface InformeParams {
  anio: number
  trimestre: number
  dimension_id: number | null
  coordinacion_id: number | null
}

export function useInforme(params: InformeParams | null) {
  return useQuery({
    queryKey: ['informe', params],
    queryFn: () => api.get<Informe>('/api/informes/trimestral', { ...params! }),
    enabled: params !== null,
    placeholderData: keepPreviousData,
  })
}

export function useMetas(anio: number) {
  return useQuery({ queryKey: ['metas', anio], queryFn: () => api.get<Meta[]>(`/api/metas/${anio}`) })
}

/** Tras cualquier cambio de datos se recalculan listados, KPIs, gráficos e informes. */
function useInvalidarDatos() {
  const qc = useQueryClient()
  return () =>
    Promise.all(
      ['actividades', 'actividad', 'estadisticas', 'informe', 'periodos', 'metas'].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    )
}

export function useGuardarActividad() {
  const invalidar = useInvalidarDatos()
  return useMutation({
    mutationFn: ({ id, datos }: { id?: number; datos: ActividadIn }) =>
      id ? api.put<Actividad>(`/api/actividades/${id}`, datos) : api.post<Actividad>('/api/actividades', datos),
    onSuccess: invalidar,
  })
}

export function useGuardarCobertura() {
  const invalidar = useInvalidarDatos()
  return useMutation({
    mutationFn: ({ id, coberturas }: { id: number; coberturas: CoberturaIn[] }) =>
      api.put<Actividad>(`/api/actividades/${id}/coberturas`, { coberturas }),
    onSuccess: invalidar,
  })
}

export function useEliminarActividad() {
  const invalidar = useInvalidarDatos()
  return useMutation({ mutationFn: (id: number) => api.delete(`/api/actividades/${id}`), onSuccess: invalidar })
}

export function useGuardarMetas(anio: number) {
  const invalidar = useInvalidarDatos()
  return useMutation({
    mutationFn: (metas: Omit<Meta, 'anio' | 'dimension'>[]) => api.put<Meta[]>(`/api/metas/${anio}`, { metas }),
    onSuccess: invalidar,
  })
}

export function useCrearCoordinacion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (nombre: string) => api.post<ItemCatalogo>('/api/catalogos/coordinaciones', { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalogos'] }),
  })
}

export function useCrearPrograma() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: Omit<Programa, 'id'>) => api.post<Programa>('/api/catalogos/programas', datos),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalogos'] }),
  })
}
