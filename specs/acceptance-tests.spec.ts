/**
 * Pruebas de aceptación end-to-end · RETO D · Bienestar al Aprendiz
 *
 * Recorren la aplicación real en el navegador (API FastAPI + React) con los usuarios demo:
 *   Login y roles · PA-01 … PA-06 · Sincronización en tiempo real entre usuarios.
 * Las fechas se calculan a partir de hoy, así que no caducan.
 * Ejecución: `npm run test:e2e` (ver playwright.config.ts).
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

type Rol = 'profesional' | 'coordinador' | 'directivo'

const DEMO: Record<Rol, { rolNombre: string; email: string; nombre: string }> = {
  profesional: { rolNombre: 'Profesional de Bienestar', email: 'profesional.demo@example.com', nombre: 'Laura Gómez' },
  coordinador: { rolNombre: 'Coordinador de Bienestar', email: 'coordinador.demo@example.com', nombre: 'Andrés Rojas' },
  directivo: { rolNombre: 'Directivo', email: 'directivo.demo@example.com', nombre: 'Marta Herrera' },
}
const PASSWORD = process.env.E2E_DEMO_PASSWORD ?? 'Bienestar2026!'

const hoy = new Date()
const ANIO = hoy.getFullYear()
const TRIMESTRE = Math.floor(hoy.getMonth() / 3) + 1
const FECHA_HOY = `${ANIO}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
const unico = (prefijo: string) => `${prefijo} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`

// ---------------------------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------------------------

async function ingresar(page: Page, rol: Rol) {
  await page.goto('/login')
  await page.getByRole('button', { name: `Ingresar como ${DEMO[rol].rolNombre}` }).click()
  await expect(page.getByTestId('usuario-rol')).toHaveText(DEMO[rol].rolNombre)
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link')

/** Llama a la API desde el navegador con la sesión del usuario (igual que lo hace la interfaz). */
async function llamarApi<T = unknown>(page: Page, metodo: string, ruta: string, cuerpo?: unknown) {
  return page.evaluate(
    async ({ metodo, ruta, cuerpo }) => {
      const sesion = JSON.parse(localStorage.getItem('bienestar.sesion') ?? '{}') as { token?: string }
      const res = await fetch(ruta, {
        method: metodo,
        headers: { Authorization: `Bearer ${sesion.token ?? ''}`, 'Content-Type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      })
      return { status: res.status, body: res.status === 204 ? null : await res.json() }
    },
    { metodo, ruta, cuerpo },
  ) as Promise<{ status: number; body: T }>
}

interface Catalogos {
  dimensiones: { id: number; nombre: string }[]
  tipos_actividad: { id: number; nombre: string }[]
  coordinaciones: { id: number; nombre: string }[]
  programas: { id: number; nombre: string; coordinacion_id: number }[]
}

async function crearActividadPorApi(page: Page, nombre: string, aprendices = 30) {
  const { body: cat } = await llamarApi<Catalogos>(page, 'GET', '/api/catalogos')
  const programa = cat.programas.find((p) => p.nombre === 'Enfermería')!
  const r = await llamarApi<{ id: number; total_aprendices: number }>(page, 'POST', '/api/actividades', {
    nombre,
    objetivo: 'Actividad creada por la prueba end-to-end para verificar la sincronización.',
    dimension_id: cat.dimensiones.find((d) => d.nombre === 'Salud')!.id,
    tipo_actividad_id: cat.tipos_actividad.find((t) => t.nombre === 'Charla')!.id,
    fecha: FECHA_HOY,
    responsable: 'Prueba E2E',
    lugar: 'Sala virtual',
    coberturas: [{ coordinacion_id: programa.coordinacion_id, programa_id: programa.id, aprendices, fichas: 1 }],
  })
  expect(r.status, JSON.stringify(r.body)).toBe(201)
  return r.body
}

const numero = (texto: string | null) => Number((texto ?? '').replace(/[^\d]/g, ''))
const kpi = (page: Page, etiqueta: string): Locator => page.locator(`[data-kpi="${etiqueta}"] [data-testid="kpi-valor"]`)
const leerKpi = async (page: Page, etiqueta: string) => numero(await kpi(page, etiqueta).textContent())

const fmt = (n: number) => n.toLocaleString('es-CO')

interface Totales {
  actividades: number
  aprendices: number
}

/** Filtra el dashboard al trimestre actual y espera a que los KPIs muestren lo que calcula la API. */
async function filtrarPeriodoActual(page: Page): Promise<Totales> {
  await page.locator('#f-anio').selectOption(String(ANIO))
  await page.locator('#f-trim').selectOption(String(TRIMESTRE))
  const { body } = await llamarApi<{ totales: Totales }>(page, 'GET', `/api/estadisticas?anio=${ANIO}&trimestre=${TRIMESTRE}`)
  await expect(kpi(page, 'Actividades')).toHaveText(fmt(body.totales.actividades))
  await expect(kpi(page, 'Aprendices impactados')).toHaveText(fmt(body.totales.aprendices))
  return body.totales
}

// ---------------------------------------------------------------------------------------------
// Login, roles y rutas protegidas
// ---------------------------------------------------------------------------------------------

test.describe('Login y control de acceso por rol', () => {
  test('valida los campos y muestra errores claros', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
    const ingresarBtn = page.getByRole('button', { name: 'Ingresar', exact: true })
    const correo = page.getByLabel('Correo electrónico')
    const clave = page.locator('#login-password')

    await ingresarBtn.click()
    await expect(page.getByText('Ingrese su correo electrónico.')).toBeVisible()
    await expect(page.getByText('Ingrese su contraseña.')).toBeVisible()
    await expect(correo).toHaveAttribute('aria-invalid', 'true')

    await correo.fill('coordinador')
    await clave.fill('cualquiera')
    await ingresarBtn.click()
    await expect(page.getByText('Ingrese un correo electrónico válido.')).toBeVisible()

    await correo.fill(DEMO.directivo.email)
    await clave.fill('clave-incorrecta')
    await ingresarBtn.click()
    await expect(page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos.' })).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)

    await page.getByRole('button', { name: 'Mostrar contraseña' }).click()
    await expect(clave).toHaveAttribute('type', 'text')
  })

  test('el acceso rápido muestra las credenciales de prueba de los tres roles', async ({ page }) => {
    await page.goto('/login')
    const demo = page.getByRole('region', { name: 'Acceso rápido de demostración' })
    for (const rol of Object.values(DEMO)) {
      const boton = demo.getByRole('button', { name: `Ingresar como ${rol.rolNombre}` })
      await expect(boton).toContainText(rol.email)
      await expect(boton).toContainText(PASSWORD)
    }
  })

  test('sin sesión las rutas redirigen al login y, al ingresar, vuelve a la ruta pedida', async ({ page }) => {
    await page.goto('/informes')
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('Correo electrónico').fill(DEMO.coordinador.email.toUpperCase())
    await page.locator('#login-password').fill(PASSWORD)
    await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
    await expect(page).toHaveURL(/\/informes$/)
    await expect(page.getByRole('heading', { name: 'Informes trimestrales' })).toBeVisible()
  })

  test('profesional: registra y consulta el historial; no accede a dashboard, informes ni configuración', async ({ page }) => {
    await ingresar(page, 'profesional')
    await expect(page).toHaveURL(/\/actividades$/)
    await expect(menu(page)).toHaveText(['Actividades'])
    await expect(page.getByRole('button', { name: 'Registrar actividad' })).toBeVisible()

    // El histórico de otros usuarios se consulta, pero no se puede modificar.
    const historica = page.getByRole('row').filter({ hasText: 'Registrada por carga histórica' }).first()
    await expect(historica).toBeVisible()
    await expect(historica.getByRole('button', { name: 'Ver detalle' })).toBeVisible()
    await expect(historica.getByRole('button', { name: 'Editar' })).toHaveCount(0)
    await expect(historica.getByRole('button', { name: 'Eliminar' })).toHaveCount(0)

    for (const ruta of ['/informes', '/configuracion', '/indicadores']) {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { name: 'Acceso restringido' })).toBeVisible()
    }
    await page.goto('/')
    await expect(page).toHaveURL(/\/actividades$/)

    // La API aplica la misma regla aunque se salte la interfaz.
    expect((await llamarApi(page, 'GET', `/api/informes/trimestral?anio=${ANIO}&trimestre=${TRIMESTRE}`)).status).toBe(403)
    expect((await llamarApi(page, 'PUT', `/api/metas/${ANIO}`, { metas: [] })).status).toBe(403)
  })

  test('coordinador: dashboard, indicadores, actividades, informes y configuración', async ({ page }) => {
    await ingresar(page, 'coordinador')
    await expect(page).toHaveURL(/\/$/)
    await expect(menu(page)).toHaveText(['Dashboard', 'Indicadores', 'Actividades', 'Informes trimestrales', 'Metas y catálogos'])
    await page.goto('/configuracion')
    await expect(page.getByRole('button', { name: 'Guardar metas' })).toBeVisible()
    // Supervisa: puede editar actividades históricas registradas por otros.
    await page.goto('/actividades')
    const historica = page.getByRole('row').filter({ hasText: 'Registrada por carga histórica' }).first()
    await expect(historica.getByRole('button', { name: 'Editar' })).toBeVisible()
  })

  test('directivo: vista ejecutiva de solo lectura', async ({ page }) => {
    await ingresar(page, 'directivo')
    await expect(page).toHaveURL(/\/indicadores$/)
    await expect(menu(page)).toHaveText(['Dashboard', 'Indicadores', 'Informes trimestrales'])
    for (const ruta of ['/actividades', '/configuracion']) {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { name: 'Acceso restringido' })).toBeVisible()
    }
    await page.goto('/informes')
    await expect(page.getByRole('button', { name: 'Exportar PDF' })).toBeVisible()
    const r = await llamarApi(page, 'POST', '/api/actividades', { nombre: 'x' })
    expect(r.status).toBe(403)
  })

  test('la sesión se mantiene al recargar y se cierra con "Cerrar sesión"', async ({ page }) => {
    await ingresar(page, 'coordinador')
    await page.reload()
    await expect(page.getByTestId('usuario-nombre')).toHaveText(DEMO.coordinador.nombre)
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => localStorage.getItem('bienestar.sesion'))).toBeNull()
    await page.goto('/indicadores')
    await expect(page).toHaveURL(/\/login$/)
  })
})

// ---------------------------------------------------------------------------------------------
// Pruebas de aceptación del RETO D
// ---------------------------------------------------------------------------------------------

test.describe('Pruebas de aceptación PA-01 … PA-06', () => {
  test('PA-01 · el profesional registra una actividad con dimensión, fecha y tipo', async ({ page }) => {
    await ingresar(page, 'profesional')
    await page.getByRole('button', { name: 'Registrar actividad' }).click()
    const modal = page.getByRole('dialog', { name: 'Registrar actividad' })

    await modal.getByRole('button', { name: 'Registrar actividad' }).click()
    await expect(page.getByText('Revise los campos marcados en rojo.')).toBeVisible()

    const nombre = unico('Taller de autocuidado E2E')
    await modal.locator('#act-nombre').fill(nombre)
    await modal.locator('#act-objetivo').fill('Fortalecer hábitos de autocuidado en los aprendices de primer trimestre.')
    await modal.locator('#act-dimension').selectOption({ label: 'Salud' })
    await modal.locator('#act-tipo').selectOption({ label: 'Taller' })
    await modal.locator('#act-fecha').fill(FECHA_HOY)
    await modal.locator('#act-resp').fill('Psicología')
    await modal.locator('#cob-0-coord').selectOption({ label: 'Coordinación Académica de Teleinformática' })
    await modal.locator('#cob-0-prog').selectOption({ label: 'Análisis y Desarrollo de Software (Tecnólogo)' })
    await modal.locator('#cob-0-apr').fill('25')
    await modal.locator('#cob-0-fic').fill('1')
    await modal.getByRole('button', { name: 'Registrar actividad' }).click()
    await expect(page.getByText('Actividad registrada.')).toBeVisible()
    await expect(modal).toBeHidden()

    await page.getByRole('searchbox', { name: 'Buscar actividades' }).fill(nombre)
    const fila = page.getByRole('row').filter({ hasText: nombre })
    await expect(fila).toContainText(`${ANIO}-Q${TRIMESTRE}`)
    await expect(fila).toContainText('Registrada por Laura Gómez')
    await expect(fila).toContainText('25')
    await expect(fila.getByRole('button', { name: 'Editar' })).toBeVisible() // es suya
  })

  test('PA-02 · la población impactada se registra después y actualiza los totales', async ({ page }) => {
    await ingresar(page, 'profesional')
    const nombre = unico('Charla de orientación E2E')
    await page.getByRole('button', { name: 'Registrar actividad' }).click()
    const modal = page.getByRole('dialog', { name: 'Registrar actividad' })
    await modal.locator('#act-nombre').fill(nombre)
    await modal.locator('#act-objetivo').fill('Orientar a los aprendices sobre los apoyos socioeconómicos disponibles.')
    await modal.locator('#act-dimension').selectOption({ label: 'Permanencia y Apoyo Socioeconómico' })
    await modal.locator('#act-tipo').selectOption({ label: 'Charla' })
    await modal.locator('#act-fecha').fill(FECHA_HOY)
    await modal.getByRole('button', { name: 'Quitar fila 1' }).click()
    await modal.getByRole('button', { name: 'Registrar actividad' }).click()
    await expect(page.getByText('Actividad registrada.')).toBeVisible()

    await page.getByRole('searchbox', { name: 'Buscar actividades' }).fill(nombre)
    const fila = page.getByRole('row').filter({ hasText: nombre })
    await expect(fila).toContainText('Pendiente')
    await fila.getByRole('button', { name: 'Registrar cobertura' }).click()

    const cobertura = page.getByRole('dialog', { name: 'Registrar población impactada' })
    await cobertura.locator('#mcob-0-coord').selectOption({ label: 'Coordinación Académica de Salud' })
    await cobertura.locator('#mcob-0-prog').selectOption({ label: 'Enfermería (Técnico)' })
    await cobertura.locator('#mcob-0-apr').fill('-3')
    await cobertura.locator('#mcob-0-fic').fill('1')
    await cobertura.getByRole('button', { name: 'Guardar cobertura' }).click()
    await expect(page.getByText('Revise los datos de cobertura.')).toBeVisible()
    await cobertura.locator('#mcob-0-apr').fill('40')
    await cobertura.locator('#mcob-0-fic').fill('2')
    await cobertura.getByRole('button', { name: 'Guardar cobertura' }).click()
    await expect(page.getByText('Cobertura guardada. Los totales se actualizaron.')).toBeVisible()

    await expect(fila).toContainText('40')
    await expect(page.getByText(/1\s+actividades · 40\s+aprendices · 2\s+fichas/)).toBeVisible()
  })

  test('PA-03 · el informe del trimestre consolida las actividades y sus estadísticas', async ({ page }) => {
    await ingresar(page, 'coordinador')
    const nombre = unico('Jornada de salud mental E2E')
    await crearActividadPorApi(page, nombre, 33)

    await page.goto('/informes')
    await page.locator('#inf-anio').selectOption(String(ANIO))
    await page.getByRole('radiogroup', { name: 'Trimestre del informe' }).getByRole('radio', { name: `Q${TRIMESTRE}` }).click()
    await expect(page.getByText(nombre)).toBeVisible()

    const { body: inf } = await llamarApi<{ periodo: { etiqueta: string }; totales: { actividades: number; aprendices: number } }>(
      page,
      'GET',
      `/api/informes/trimestral?anio=${ANIO}&trimestre=${TRIMESTRE}`,
    )
    expect(inf.periodo.etiqueta).toBe(`${ANIO}-Q${TRIMESTRE}`)
    expect(inf.totales.aprendices).toBeGreaterThanOrEqual(33)
    await expect(page.getByText(inf.periodo.etiqueta).first()).toBeVisible()
  })

  test('PA-04 · el informe se exporta a Excel y PDF', async ({ page }) => {
    await ingresar(page, 'directivo')
    await page.goto('/informes')
    await expect(page.getByRole('button', { name: 'Exportar Excel' })).toBeEnabled()

    const [excel] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Excel' }).click()])
    expect(excel.suggestedFilename()).toMatch(/\.xlsx$/)
    const xlsx = await readFile(await excel.path())
    expect(xlsx.subarray(0, 2).toString()).toBe('PK') // contenedor ZIP de Office Open XML
    expect(xlsx.length).toBeGreaterThan(5_000)

    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar PDF' }).click()])
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/)
    const bytes = await readFile(await pdf.path())
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  })

  test('PA-05 · al filtrar por coordinación, KPIs y listado muestran solo esa coordinación', async ({ page }) => {
    await ingresar(page, 'coordinador')
    const { body: cat } = await llamarApi<Catalogos>(page, 'GET', '/api/catalogos')
    const salud = cat.coordinaciones.find((c) => c.nombre === 'Coordinación Académica de Salud')!
    const { body: esperado } = await llamarApi<{ totales: { actividades: number; aprendices: number } }>(
      page,
      'GET',
      `/api/estadisticas?coordinacion_id=${salud.id}`,
    )

    await page.locator('#f-coord').selectOption({ label: salud.nombre })
    await expect(kpi(page, 'Aprendices impactados')).toHaveText(fmt(esperado.totales.aprendices))
    await expect(kpi(page, 'Actividades')).toHaveText(fmt(esperado.totales.actividades))

    await menu(page).getByText('Actividades', { exact: true }).click()
    await expect(page.locator('#f-coord')).toHaveValue(String(salud.id)) // el filtro se conserva
    await expect(page.getByText(`${fmt(esperado.totales.actividades)} actividades ·`)).toBeVisible()
  })

  test('PA-06 · el dashboard genera gráficos, ranking e indicadores sin errores', async ({ page }) => {
    const errores: string[] = []
    page.on('pageerror', (e) => errores.push(e.message))
    await ingresar(page, 'coordinador')
    for (const titulo of ['Distribución por dimensión', 'Evolución por trimestre', 'Ranking de actividades', 'Cobertura por coordinación']) {
      await expect(page.getByRole('heading', { name: titulo })).toBeVisible()
    }
    await expect(page.locator('.recharts-surface').first()).toBeVisible()
    expect(await page.locator('.recharts-surface').count()).toBeGreaterThanOrEqual(3)
    expect(await leerKpi(page, 'Actividades')).toBeGreaterThan(0)

    await menu(page).getByText('Indicadores', { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Indicadores de gestión' })).toBeVisible()
    await expect(kpi(page, 'Cumplimiento de metas')).toBeVisible()
    expect(errores).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Tiempo real: dos usuarios conectados a la vez
// ---------------------------------------------------------------------------------------------

test.describe('Sincronización en tiempo real', () => {
  test('lo que registra un profesional aparece al instante en el dashboard y el listado del coordinador', async ({ browser }) => {
    const ctxCoordinador = await browser.newContext()
    const ctxProfesional = await browser.newContext()
    const coordinador = await ctxCoordinador.newPage()
    const coordinadorListado = await ctxCoordinador.newPage()
    const profesional = await ctxProfesional.newPage()
    try {
      await ingresar(coordinador, 'coordinador')
      const antes = await filtrarPeriodoActual(coordinador)
      await expect(coordinador.locator('[data-estado="en_vivo"]').first()).toBeVisible()

      await coordinadorListado.goto('/actividades')
      await expect(coordinadorListado.locator('[data-estado="en_vivo"]').first()).toBeVisible()
      const nombre = unico('Torneo en vivo E2E')
      await coordinadorListado.getByRole('searchbox', { name: 'Buscar actividades' }).fill(nombre)
      await expect(coordinadorListado.getByText('No se encontraron actividades')).toBeVisible()

      await ingresar(profesional, 'profesional')
      const creada = await crearActividadPorApi(profesional, nombre, 57)

      // Sin recargar: KPIs y listado del coordinador cambian solos.
      await expect(kpi(coordinador, 'Actividades')).toHaveText(fmt(antes.actividades + 1))
      await expect(kpi(coordinador, 'Aprendices impactados')).toHaveText(fmt(antes.aprendices + 57))
      await expect(coordinadorListado.getByRole('row').filter({ hasText: nombre })).toContainText('57')

      // El coordinador elimina la actividad y el profesional ve el cambio en su listado.
      await profesional.getByRole('searchbox', { name: 'Buscar actividades' }).fill(nombre)
      await expect(profesional.getByRole('row').filter({ hasText: nombre })).toBeVisible()
      expect((await llamarApi(coordinador, 'DELETE', `/api/actividades/${creada.id}`)).status).toBe(204)
      await expect(profesional.getByText('No se encontraron actividades')).toBeVisible()
      await expect(kpi(coordinador, 'Actividades')).toHaveText(fmt(antes.actividades))
    } finally {
      await ctxCoordinador.close()
      await ctxProfesional.close()
    }
  })
})
