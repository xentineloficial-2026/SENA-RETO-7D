import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  destinoTrasLogin,
  esRol,
  NOMBRES_ROL,
  PERMISOS_POR_ROL,
  permisoDeRuta,
  puedeModificarActividad,
  rutaInicio,
  SECCIONES,
  tienePermiso,
  type Rol,
  type Usuario,
} from './permisos'

const usuario = (rol: Rol, id = `id-${rol}`): Usuario => ({
  id,
  email: `${rol}@prueba.test`,
  nombre: rol,
  rol,
  rol_nombre: NOMBRES_ROL[rol],
  permisos: [...PERMISOS_POR_ROL[rol]],
})

/** Lee la matriz de backend/app/permisos.py: el frontend debe mostrar exactamente lo que la API permite. */
function matrizBackend(): Record<string, string[]> {
  const py = readFileSync(resolve(__dirname, '../../../backend/app/permisos.py'), 'utf8')
  const matriz: Record<string, string[]> = {}
  for (const m of py.matchAll(/"(profesional|coordinador|directivo)": frozenset\(\{([\s\S]*?)\}\)/g)) {
    matriz[m[1]] = [...m[2].matchAll(/"([a-z_.]+)"/g)].map((x) => x[1]).sort()
  }
  return matriz
}

describe('matriz de permisos', () => {
  it('es idéntica a la del backend (backend/app/permisos.py)', () => {
    const backend = matrizBackend()
    expect(Object.keys(backend).sort()).toEqual(['coordinador', 'directivo', 'profesional'])
    for (const rol of ['profesional', 'coordinador', 'directivo'] as const) {
      expect([...PERMISOS_POR_ROL[rol]].sort(), rol).toEqual(backend[rol])
    }
  })

  it('profesional: registra y consulta historial; sin dashboard, informes ni configuración', () => {
    const p = usuario('profesional')
    expect(tienePermiso(p, 'actividades.crear')).toBe(true)
    expect(tienePermiso(p, 'actividades.ver')).toBe(true)
    for (const prohibido of ['dashboard.ver', 'informes.ver', 'configuracion.editar', 'actividades.editar_todas'] as const) {
      expect(tienePermiso(p, prohibido)).toBe(false)
    }
  })

  it('coordinador: dashboard, informes, exportación, supervisión y configuración', () => {
    const c = usuario('coordinador')
    for (const permiso of ['dashboard.ver', 'informes.exportar', 'actividades.editar_todas', 'configuracion.editar'] as const) {
      expect(tienePermiso(c, permiso)).toBe(true)
    }
  })

  it('directivo: solo lectura de indicadores e informes', () => {
    const d = usuario('directivo')
    expect(tienePermiso(d, 'indicadores.ver')).toBe(true)
    expect(tienePermiso(d, 'informes.exportar')).toBe(true)
    for (const prohibido of ['actividades.crear', 'actividades.editar_propias', 'configuracion.editar'] as const) {
      expect(tienePermiso(d, prohibido)).toBe(false)
    }
  })

  it('sin usuario no hay permisos', () => {
    expect(tienePermiso(null, 'actividades.ver')).toBe(false)
    expect(esRol('superadmin')).toBe(false)
    expect(esRol('directivo')).toBe(true)
  })
})

describe('regla de propiedad de actividades', () => {
  it('el profesional modifica solo lo que registró', () => {
    const p = usuario('profesional', 'u1')
    expect(puedeModificarActividad(p, { creado_por: 'u1' })).toBe(true)
    expect(puedeModificarActividad(p, { creado_por: 'otro' })).toBe(false)
    expect(puedeModificarActividad(p, { creado_por: null })).toBe(false)
  })

  it('el coordinador supervisa todas; el directivo ninguna', () => {
    expect(puedeModificarActividad(usuario('coordinador'), { creado_por: 'otro' })).toBe(true)
    expect(puedeModificarActividad(usuario('coordinador'), { creado_por: null })).toBe(true)
    expect(puedeModificarActividad(usuario('directivo', 'u1'), { creado_por: 'u1' })).toBe(false)
    expect(puedeModificarActividad(null, { creado_por: 'u1' })).toBe(false)
  })
})

describe('rutas por rol', () => {
  it('cada rol inicia en una sección que puede ver', () => {
    for (const rol of ['profesional', 'coordinador', 'directivo'] as const) {
      const permiso = permisoDeRuta(rutaInicio(rol))
      expect(permiso).not.toBeNull()
      expect(tienePermiso(usuario(rol), permiso!)).toBe(true)
    }
    expect(rutaInicio('profesional')).toBe('/actividades')
    expect(rutaInicio('coordinador')).toBe('/')
    expect(rutaInicio('directivo')).toBe('/indicadores')
  })

  it('tras el login vuelve a la ruta pedida solo si el rol puede verla', () => {
    expect(destinoTrasLogin(usuario('coordinador'), '/informes?x=1')).toBe('/informes?x=1')
    expect(destinoTrasLogin(usuario('profesional'), '/informes')).toBe('/actividades')
    expect(destinoTrasLogin(usuario('directivo'), '/configuracion')).toBe('/indicadores')
    expect(destinoTrasLogin(usuario('directivo'), '/login')).toBe('/indicadores')
    expect(destinoTrasLogin(usuario('profesional'), null)).toBe('/actividades')
  })

  it('cada sección del menú exige un permiso', () => {
    expect(SECCIONES.map((s) => permisoDeRuta(s.ruta))).toEqual(SECCIONES.map((s) => s.permiso))
    expect(permisoDeRuta('/actividades/')).toBe('actividades.ver')
    expect(permisoDeRuta('/desconocida')).toBeNull()
  })
})
