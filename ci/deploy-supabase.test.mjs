/**
 * Prueba de ci/deploy-supabase.sh de punta a punta contra un PostgreSQL real (con el shim de
 * Supabase) y una API de administración de Supabase Auth simulada que escribe en auth.users.
 *
 * Se ejecuta solo si DEPLOY_TEST_DB_URL apunta a una base PostgreSQL desechable (el job
 * "supabase-sql" del CI la define). ¡La base se vacía al empezar!
 *   DEPLOY_TEST_DB_URL=postgresql://postgres:postgres@localhost:5432/deploy_test npm run test:ci
 */
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const DB = process.env.DEPLOY_TEST_DB_URL
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'deploy-supabase.sh')
const ejecutar = promisify(execFile)

const sql = (consulta) => execFileSync('psql', [DB, '-v', 'ON_ERROR_STOP=1', '-qAtX', '-c', consulta], { encoding: 'utf8' }).trim()
const literal = (v) => `'${String(v).replaceAll("'", "''")}'`

describe('ci/deploy-supabase.sh', { skip: !DB && 'defina DEPLOY_TEST_DB_URL para probar el despliegue' }, () => {
  let servidor
  let url
  const llamadas = []

  before(async () => {
    sql('drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop publication if exists supabase_realtime;')
    // API de administración de Supabase Auth simulada sobre la tabla auth.users del shim.
    servidor = createServer((req, res) => {
      let cuerpo = ''
      req.on('data', (d) => (cuerpo += d))
      req.on('end', () => {
        llamadas.push({ metodo: req.method, url: req.url, headers: req.headers })
        const responder = (status, datos) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(datos))
        }
        if (req.headers.apikey !== 'sb_secret_prueba') return responder(401, { message: 'Invalid API key' })
        const datos = cuerpo ? JSON.parse(cuerpo) : {}
        if (req.method === 'POST' && req.url === '/auth/v1/admin/users') {
          if (sql(`select count(*) from auth.users where email = ${literal(datos.email)}`) !== '0') {
            return responder(422, { code: 'email_exists', msg: 'A user with this email address has already been registered' })
          }
          const id = sql(
            `insert into auth.users (email, raw_app_meta_data, raw_user_meta_data) values (${literal(datos.email)}, ` +
              `${literal(JSON.stringify(datos.app_metadata))}::jsonb, ${literal(JSON.stringify(datos.user_metadata))}::jsonb) returning id`,
          )
          return responder(200, { id, email: datos.email })
        }
        if (req.method === 'GET' && req.url.startsWith('/auth/v1/admin/users')) {
          const filas = sql(`select coalesce(json_agg(json_build_object('id', id, 'email', email)), '[]') from auth.users`)
          return responder(200, { users: JSON.parse(filas) })
        }
        const m = req.url.match(/^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/)
        if (req.method === 'PUT' && m) {
          sql(`update auth.users set raw_app_meta_data = ${literal(JSON.stringify(datos.app_metadata))}::jsonb where id = ${literal(m[1])}`)
          return responder(200, { id: m[1] })
        }
        return responder(404, { message: 'no encontrado' })
      })
    })
    await new Promise((r) => servidor.listen(0, '127.0.0.1', r))
    url = `http://127.0.0.1:${servidor.address().port}`
  })
  after(() => servidor?.close())

  const entorno = (extra = {}) => ({
    ...process.env,
    DEPLOY_ENV_FILE: '/dev/null', // nunca usa un ci/.env real durante las pruebas
    SUPABASE_DB_URL: DB,
    SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_prueba',
    DEMO_PASSWORD: 'Clave-De-Prueba-1',
    ...extra,
  })

  it('valida el esquema sin cambiar la base (--solo-validar)', async () => {
    const { stdout } = await ejecutar(SCRIPT, ['--con-shim', '--solo-validar'], { env: entorno() })
    assert.match(stdout, /aplican sin errores/)
    assert.equal(sql("select count(*) from pg_tables where schemaname = 'public'"), '0')
  })

  it('despliega esquema, RLS, Realtime, semilla y los usuarios demo con su rol', async () => {
    const { stdout } = await ejecutar(SCRIPT, ['--con-shim', '--sin-healthcheck'], { env: entorno() })
    assert.match(stdout, /Despliegue completado/)
    assert.match(stdout, /profesional\.demo@example\.com creado con rol profesional/)
    assert.equal(
      sql("select string_agg(role, ',' order by role) from public.profiles where email like '%.demo@example.com'"),
      'coordinador,directivo,profesional',
    )
    assert.ok(Number(sql('select count(*) from public.actividades')) > 0)
    assert.ok(Number(sql("select count(*) from pg_policies where schemaname = 'public'")) >= 20)
    // Con claves sb_secret_ no se envía "Authorization: Bearer".
    assert.ok(llamadas.every((l) => l.headers.authorization === undefined))
    assert.ok(llamadas.every((l) => !l.url.includes('Clave-De-Prueba-1')))
  })

  it('es idempotente: una segunda ejecución actualiza los usuarios sin duplicar datos', async () => {
    const antes = sql('select count(*) from public.actividades')
    llamadas.length = 0
    const { stdout } = await ejecutar(SCRIPT, ['--con-shim', '--sin-healthcheck'], { env: entorno() })
    assert.match(stdout, /directivo\.demo@example\.com actualizado/)
    assert.equal(llamadas.filter((l) => l.metodo === 'PUT').length, 3)
    assert.equal(sql('select count(*) from public.actividades'), antes)
    assert.equal(sql("select count(*) from public.profiles where email like '%.demo@example.com'"), '3')
  })

  it('explica qué variable falta', async () => {
    await assert.rejects(
      ejecutar(SCRIPT, ['--sin-healthcheck'], { env: entorno({ SUPABASE_DB_URL: '' }) }),
      (e) => /Falta la variable SUPABASE_DB_URL/.test(e.stderr),
    )
    await assert.rejects(
      ejecutar(SCRIPT, ['--sin-healthcheck'], { env: entorno({ SUPABASE_SERVICE_ROLE_KEY: '' }) }),
      (e) => /Falta la variable SUPABASE_SERVICE_ROLE_KEY/.test(e.stderr),
    )
  })

  it('rechaza opciones desconocidas', async () => {
    await assert.rejects(ejecutar(SCRIPT, ['--borrar-todo'], { env: entorno() }), (e) => e.code === 2 && /Opción desconocida/.test(e.stderr))
  })
})
