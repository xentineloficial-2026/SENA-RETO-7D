/**
 * Pruebas de ci/healthcheck.js con un Supabase simulado (servidor HTTP local y WebSocket falso).
 * Ejecución: npm run test:ci   (node --test "ci/*.test.mjs")
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { ejecutarHealthcheck, leerConfiguracion, resumen } from './healthcheck.js'

const USUARIO = { id: '00000000-0000-4000-8000-0000000000c1', email: 'coordinador.demo@example.com' }

/** Estado del Supabase simulado; cada prueba lo ajusta. */
const estado = {}
function reiniciar() {
  Object.assign(estado, {
    password: 'Bienestar2026!',
    anonLee: false,
    perfil: [{ role: 'coordinador', nombre: 'Andrés Rojas' }],
    orgDelProyecto: 'apexorgid',
    organizaciones: [
      { id: 'apexorgid', name: 'Apex' },
      { id: 'otraorg', name: 'Xentinel' },
    ],
    apiRol: 'coordinador',
    peticiones: [],
  })
}

let servidor
let base
before(async () => {
  servidor = createServer((req, res) => {
    let cuerpo = ''
    req.on('data', (d) => (cuerpo += d))
    req.on('end', () => {
      estado.peticiones.push({ url: req.url, headers: req.headers })
      const auth = req.headers.authorization ?? ''
      const responder = (status, datos, extra = {}) => {
        res.writeHead(status, { 'Content-Type': 'application/json', ...extra })
        res.end(JSON.stringify(datos))
      }
      if (req.url === '/auth/v1/health') return responder(200, { name: 'GoTrue' })
      if (req.url.startsWith('/auth/v1/token')) {
        const { email, password } = JSON.parse(cuerpo)
        if (email === USUARIO.email && password === estado.password) {
          return responder(200, { access_token: 'jwt-usuario', user: USUARIO })
        }
        return responder(400, { error_description: 'Invalid login credentials' })
      }
      if (req.url.startsWith('/rest/v1/actividades')) {
        if (auth === 'Bearer jwt-usuario') return responder(200, [{ id: 1 }], { 'Content-Range': '0-0/44' })
        return estado.anonLee ? responder(200, [{ id: 1 }]) : responder(401, { message: 'permission denied for table actividades' })
      }
      if (req.url.startsWith('/rest/v1/profiles')) return responder(200, auth === 'Bearer jwt-usuario' ? estado.perfil : [])
      if (req.url === '/api/auth/me') {
        return auth === 'Bearer jwt-usuario' ? responder(200, { rol: estado.apiRol }) : responder(401, { detail: 'No autenticado' })
      }
      if (req.url === '/v1/projects/abcdefghij') {
        return auth === 'Bearer token-personal'
          ? responder(200, { name: 'Bienestar', organization_id: estado.orgDelProyecto })
          : responder(401, { message: 'Unauthorized' })
      }
      if (req.url === '/v1/organizations') return responder(200, estado.organizaciones)
      return responder(404, { message: 'no encontrado' })
    })
  })
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${servidor.address().port}`
})
after(() => servidor.close())

/** WebSocket de Realtime simulado: responde a phx_join con ok o error. */
function webSocketFalso({ aceptar = true } = {}) {
  return class {
    static abiertos = []
    constructor(url) {
      this.url = url
      this.constructor.abiertos.push(url)
      setTimeout(() => this.onopen?.(), 1)
    }
    send(texto) {
      const msg = JSON.parse(texto)
      assert.equal(msg.event, 'phx_join')
      assert.equal(msg.payload.access_token, 'jwt-usuario')
      assert.deepEqual(msg.payload.config.postgres_changes, [{ event: '*', schema: 'public', table: 'actividades' }])
      const payload = aceptar ? { status: 'ok', response: {} } : { status: 'error', response: { reason: 'Unauthorized' } }
      setTimeout(() => this.onmessage?.({ data: JSON.stringify({ event: 'phx_reply', ref: msg.ref, payload }) }), 1)
    }
    close() {}
  }
}

function configuracion(extra = {}) {
  return {
    ...leerConfiguracion({
      SUPABASE_URL: base,
      SUPABASE_PROJECT_REF: 'abcdefghij',
      SUPABASE_ANON_KEY: 'sb_publishable_prueba',
      SUPABASE_MANAGEMENT_API: base,
      HEALTHCHECK_TIMEOUT_MS: '2000',
    }),
    ...extra,
  }
}

const porNombre = (resultados) => Object.fromEntries(resultados.map((r) => [r.nombre, r]))

describe('ci/healthcheck.js', () => {
  it('exige SUPABASE_URL y SUPABASE_ANON_KEY', () => {
    assert.throws(() => leerConfiguracion({}), /Faltan variables: SUPABASE_URL, SUPABASE_ANON_KEY/)
    const cfg = leerConfiguracion({ SUPABASE_URL: 'https://abcdefghij.supabase.co/', SUPABASE_ANON_KEY: 'x' })
    assert.equal(cfg.ref, 'abcdefghij')
    assert.equal(cfg.org, 'Apex')
    assert.equal(cfg.url, 'https://abcdefghij.supabase.co')
  })

  it('todo correcto: Auth, RLS, sesión demo, perfil, Realtime, API y organización Apex', async () => {
    reiniciar()
    const WS = webSocketFalso()
    const cfg = configuracion({ accessToken: 'token-personal', apiUrl: base })
    const resultados = await ejecutarHealthcheck(cfg, { WebSocket: WS })
    const { fallas, texto } = resumen(resultados)
    assert.equal(fallas, 0, texto)
    const r = porNombre(resultados)
    assert.match(r['Perfil y rol en public.profiles'].detalle, /rol coordinador/)
    assert.match(r['Lectura de actividades con RLS'].detalle, /44 actividades/)
    assert.match(r['Organización "Apex"'].detalle, /en la organización Apex/)
    assert.match(r['API FastAPI con token de Supabase'].detalle, /rol coordinador/)
    assert.match(WS.abiertos[0], /^ws:\/\/127\.0\.0\.1:\d+\/realtime\/v1\/websocket\?apikey=sb_publishable_prueba/)
    // Clave publishable: no se envía como Bearer en las peticiones anónimas.
    const anonima = estado.peticiones.find((p) => p.url === '/auth/v1/health')
    assert.equal(anonima.headers.authorization, undefined)
    assert.equal(anonima.headers.apikey, 'sb_publishable_prueba')
  })

  it('falla si el proyecto está en otra organización', async () => {
    reiniciar()
    estado.orgDelProyecto = 'otraorg'
    const resultados = await ejecutarHealthcheck(configuracion({ accessToken: 'token-personal' }), { WebSocket: webSocketFalso() })
    const org = porNombre(resultados)['Organización "Apex"']
    assert.equal(org.ok, false)
    assert.match(org.detalle, /organización "Xentinel", no en "Apex"/)
    assert.equal(resumen(resultados).fallas, 1)
  })

  it('sin token personal la organización queda como advertencia, no como falla', async () => {
    reiniciar()
    const resultados = await ejecutarHealthcheck(configuracion(), { WebSocket: webSocketFalso() })
    const org = porNombre(resultados)['Organización "Apex"']
    assert.equal(org.ok, false)
    assert.equal(org.opcional, true)
    assert.equal(resumen(resultados).fallas, 0)
  })

  it('detecta RLS desactivado para el rol anónimo', async () => {
    reiniciar()
    estado.anonLee = true
    const r = porNombre(await ejecutarHealthcheck(configuracion(), { WebSocket: webSocketFalso() }))
    assert.equal(r['RLS para usuarios anónimos'].ok, false)
    assert.match(r['RLS para usuarios anónimos'].detalle, /sql\/002_rls\.sql/)
  })

  it('informa credenciales demo incorrectas y omite las pruebas que requieren sesión', async () => {
    reiniciar()
    estado.password = 'otra'
    const resultados = await ejecutarHealthcheck(configuracion(), { WebSocket: webSocketFalso() })
    const r = porNombre(resultados)
    assert.equal(r['Inicio de sesión del usuario demo'].ok, false)
    assert.match(r['Inicio de sesión del usuario demo'].detalle, /Invalid login credentials/)
    assert.equal(r['Supabase Realtime (postgres_changes)'], undefined)
  })

  it('detecta un usuario sin perfil y una suscripción de Realtime rechazada', async () => {
    reiniciar()
    estado.perfil = []
    const r = porNombre(await ejecutarHealthcheck(configuracion(), { WebSocket: webSocketFalso({ aceptar: false }) }))
    assert.equal(r['Perfil y rol en public.profiles'].ok, false)
    assert.equal(r['Supabase Realtime (postgres_changes)'].ok, false)
    assert.match(r['Supabase Realtime (postgres_changes)'].detalle, /Unauthorized/)
  })
})
