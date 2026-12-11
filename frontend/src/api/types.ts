// Contratos de la API (espejo de backend/app/schemas.py y services/consolidacion.py)

export interface Dimension {
  id: number
  nombre: string
  descripcion: string
}
export interface ItemCatalogo {
  id: number
  nombre: string
}
export interface Programa {
  id: number
  nombre: string
  nivel: string
  coordinacion_id: number
}
export interface Catalogos {
  dimensiones: Dimension[]
  tipos_actividad: ItemCatalogo[]
  coordinaciones: ItemCatalogo[]
  programas: Programa[]
}
export interface Periodos {
  anios: number[]
  actual: { anio: number; trimestre: number }
}

export interface Cobertura {
  id: number
  coordinacion_id: number
  coordinacion: string
  programa_id: number
  programa: string
  nivel: string
  aprendices: number
  fichas: number
}
export interface CoberturaIn {
  coordinacion_id: number
  programa_id: number
  aprendices: number
  fichas: number
}

export interface Actividad {
  id: number
  nombre: string
  objetivo: string
  dimension_id: number
  dimension: string
  tipo_actividad_id: number
  tipo_actividad: string
  fecha: string
  anio: number
  trimestre: number
  periodo: string
  responsable: string | null
  lugar: string | null
  coberturas: Cobertura[]
  total_aprendices: number
  total_fichas: number
  creado_en: string
  actualizado_en: string
  /** Usuario que registró la actividad (null en el histórico cargado antes del control de acceso). */
  creado_por: string | null
  creado_por_nombre: string | null
}
export interface ActividadIn {
  nombre: string
  objetivo: string
  dimension_id: number
  tipo_actividad_id: number
  fecha: string
  responsable: string | null
  lugar: string | null
  coberturas: CoberturaIn[]
}

export interface ActividadesPagina {
  items: Actividad[]
  total: number
  page: number
  page_size: number
  totales: { actividades: number; aprendices: number; fichas: number }
}

export interface Totales {
  actividades: number
  aprendices: number
  fichas: number
  promedio_aprendices_actividad: number
  promedio_aprendices_ficha: number
  promedio_fichas_actividad: number
  actividades_sin_cobertura: number
  programas_impactados: number
  coordinaciones_impactadas: number
  dimensiones_atendidas: number
}
export interface Comparativo {
  periodo: string
  actividades: number
  aprendices: number
  fichas: number
}
export interface Grupo {
  id: number
  nombre: string
  actividades: number
  aprendices: number
  fichas: number
  promedio_aprendices_actividad: number
  promedio_aprendices_ficha: number
  participacion_pct: number
}
export interface GrupoPrograma {
  id: number
  nombre: string
  nivel: string
  coordinacion: string
  actividades: number
  aprendices: number
  fichas: number
  participacion_pct: number
}
export interface PuntoTrimestre {
  anio: number
  trimestre: number
  periodo: string
  actividades: number
  aprendices: number
  fichas: number
  promedio_aprendices_actividad: number
  promedio_aprendices_ficha: number
}
export interface ItemRanking {
  posicion: number
  id: number
  nombre: string
  dimension: string
  tipo_actividad: string
  fecha: string
  periodo: string
  aprendices: number
  fichas: number
}
export interface ItemCumplimiento {
  id: number
  nombre: string
  meta_actividades: number
  actividades: number
  cumplimiento_actividades_pct: number | null
  meta_aprendices: number
  aprendices: number
  cumplimiento_aprendices_pct: number | null
}
export interface Cumplimiento {
  disponible: boolean
  motivo: string | null
  items: ItemCumplimiento[]
  total: Omit<ItemCumplimiento, 'id' | 'nombre'> | null
}

export interface Estadisticas {
  totales: Totales
  comparativo: Comparativo | null
  por_dimension: Grupo[]
  por_coordinacion: Grupo[]
  por_tipo: Grupo[]
  por_trimestre: PuntoTrimestre[]
  ranking: ItemRanking[]
  cumplimiento: Cumplimiento
}

export interface Informe extends Omit<Estadisticas, 'por_trimestre'> {
  periodo: {
    anio: number
    trimestre: number
    etiqueta: string
    nombre: string
    fecha_inicio: string
    fecha_fin: string
  }
  filtros_aplicados: { dimension?: string; coordinacion?: string; tipo_actividad?: string }
  generado_en: string
  por_programa: GrupoPrograma[]
  actividades: Actividad[]
}

export interface Meta {
  anio: number
  trimestre: number
  dimension_id: number
  dimension: string
  meta_actividades: number
  meta_aprendices: number
}

export interface Filtros {
  anio: number | null
  trimestre: number | null
  dimension_id: number | null
  coordinacion_id: number | null
}

export interface UsuarioDemo {
  rol: import('../lib/permisos').Rol
  rol_nombre: string
  nombre: string
  email: string
  password: string
}

export interface AuthConfig {
  modo: 'local' | 'supabase'
  demo: UsuarioDemo[]
}

export interface SesionLocal {
  access_token: string
  token_type: 'bearer'
  expira_en: string
  usuario: import('../lib/permisos').Usuario
}
