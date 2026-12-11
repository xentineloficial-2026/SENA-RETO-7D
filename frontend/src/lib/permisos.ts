/**
 * Matriz de permisos por rol. Es la misma de backend/app/permisos.py: la API la aplica en cada
 * endpoint y Supabase la aplica con RLS (sql/002_rls.sql). Aquí solo decide qué ve el usuario.
 */
export type Rol = 'profesional' | 'coordinador' | 'directivo'

export type Permiso =
  | 'actividades.ver'
  | 'actividades.crear'
  | 'actividades.editar_propias'
  | 'actividades.editar_todas'
  | 'dashboard.ver'
  | 'indicadores.ver'
  | 'informes.ver'
  | 'informes.exportar'
  | 'configuracion.editar'

export const PERMISOS_POR_ROL: Record<Rol, readonly Permiso[]> = {
  profesional: ['actividades.ver', 'actividades.crear', 'actividades.editar_propias'],
  coordinador: [
    'actividades.ver',
    'actividades.crear',
    'actividades.editar_propias',
    'actividades.editar_todas',
    'dashboard.ver',
    'indicadores.ver',
    'informes.ver',
    'informes.exportar',
    'configuracion.editar',
  ],
  directivo: ['dashboard.ver', 'indicadores.ver', 'informes.ver', 'informes.exportar'],
}

export const NOMBRES_ROL: Record<Rol, string> = {
  profesional: 'Profesional de Bienestar',
  coordinador: 'Coordinador de Bienestar',
  directivo: 'Directivo',
}

export const DESCRIPCION_ROL: Record<Rol, string> = {
  profesional: 'Registra actividades y población impactada; consulta el historial.',
  coordinador: 'Dashboard, informes y exportación; supervisa todas las actividades.',
  directivo: 'Vista ejecutiva de indicadores e informes consolidados (solo lectura).',
}

export interface Usuario {
  id: string
  email: string
  nombre: string
  rol: Rol
  rol_nombre: string
  permisos: Permiso[]
}

export function esRol(valor: unknown): valor is Rol {
  return valor === 'profesional' || valor === 'coordinador' || valor === 'directivo'
}

export function tienePermiso(usuario: Pick<Usuario, 'permisos'> | null | undefined, permiso: Permiso): boolean {
  return !!usuario && usuario.permisos.includes(permiso)
}

/** Regla de propiedad: el profesional solo modifica lo que registró; el coordinador supervisa todo. */
export function puedeModificarActividad(
  usuario: Pick<Usuario, 'id' | 'permisos'> | null | undefined,
  actividad: { creado_por: string | null },
): boolean {
  if (!usuario) return false
  if (tienePermiso(usuario, 'actividades.editar_todas')) return true
  return (
    tienePermiso(usuario, 'actividades.editar_propias') &&
    actividad.creado_por !== null &&
    actividad.creado_por === usuario.id
  )
}

/** Secciones de la aplicación y el permiso que exige cada una (menú y rutas protegidas). */
export const SECCIONES = [
  { ruta: '/', etiqueta: 'Dashboard', permiso: 'dashboard.ver' },
  { ruta: '/indicadores', etiqueta: 'Indicadores', permiso: 'indicadores.ver' },
  { ruta: '/actividades', etiqueta: 'Actividades', permiso: 'actividades.ver' },
  { ruta: '/informes', etiqueta: 'Informes trimestrales', permiso: 'informes.ver' },
  { ruta: '/configuracion', etiqueta: 'Metas y catálogos', permiso: 'configuracion.editar' },
] as const satisfies readonly { ruta: string; etiqueta: string; permiso: Permiso }[]

const INICIO_POR_ROL: Record<Rol, string> = {
  profesional: '/actividades',
  coordinador: '/',
  directivo: '/indicadores',
}

/** Página a la que llega cada rol al iniciar sesión. */
export function rutaInicio(rol: Rol): string {
  return INICIO_POR_ROL[rol]
}

/** Permiso que exige una ruta (null si la ruta no es una sección conocida). */
export function permisoDeRuta(ruta: string): Permiso | null {
  const limpia = ruta.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return SECCIONES.find((s) => s.ruta === limpia)?.permiso ?? null
}

/** A dónde volver después del login: la ruta pedida si el rol puede verla; si no, su inicio. */
export function destinoTrasLogin(usuario: Usuario, pedida: string | null | undefined): string {
  if (pedida && pedida !== '/login') {
    const permiso = permisoDeRuta(pedida)
    if (permiso && tienePermiso(usuario, permiso)) return pedida
  }
  return rutaInicio(usuario.rol)
}
