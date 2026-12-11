#!/usr/bin/env node
/**
 * ci/healthcheck.js · Verifica que el proyecto de Supabase (organización "Apex") esté listo para
 * Bienestar al Aprendiz:
 *
 *   1. Supabase Auth responde.
 *   2. RLS protege los datos: el rol anónimo no puede leer actividades.
 *   3. El usuario demo coordinador inicia sesión y tiene su perfil con rol en public.profiles.
 *   4. Con su sesión lee actividades a través de RLS.
 *   5. Supabase Realtime acepta la suscripción postgres_changes a public.actividades.
 *   6. (opcional, API_URL) La API FastAPI valida el token de Supabase y devuelve el rol.
 *   7. (opcional, SUPABASE_ACCESS_TOKEN) El proyecto pertenece a la organización SUPABASE_ORG (Apex).
 *
 * Uso:  node ci/healthcheck.js        (lee las variables del entorno; ver ci/.env.example)
 * Sale con código 0 si todo está bien, 1 si alguna verificación falla y 2 si falta configuración.
 */
import { pathToFileURL } from 'node:url'

const DEMO_COORDINADOR = 'coordinador.demo@example.com'

/** Configuración a partir de variables de entorno. Lanza un error si falta algo obligatorio. */
export function leerConfiguracion(env = process.env) {
  const faltan = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'].filter((k) => !env[k])
  if (faltan.length) {
    const error = new Error(`Faltan variables: ${faltan.join(', ')}. Vea ci/.env.example.`)
    error.codigo = 2
    throw error
  }
  const url = env.SUPABASE_URL.replace(/\/+$/, '')
  return {
    url,
    ref: env.SUPABASE_PROJECT_REF || new URL(url).hostname.split('.')[0],
    anonKey: env.SUPABASE_ANON_KEY,
    demoEmail: env.DEMO_EMAIL || DEMO_COORDINADOR,
    demoPassword: env.DEMO_PASSWORD || 'Bienestar2026!',
    apiUrl: (env.API_URL || '').replace(/\/+$/, ''),
    org: env.SUPABASE_ORG || 'Apex',
    accessToken: env.SUPABASE_ACCESS_TOKEN || '',
    managementApi: (env.SUPABASE_MANAGEMENT_API || 'https://api.supabase.com').replace(/\/+$/, ''),
    timeoutMs: Number(env.HEALTHCHECK_TIMEOUT_MS || 10000),
  }
}

/** Cabeceras para la API de Supabase. Las claves sb_publishable_ no son JWT: solo van en "apikey". */
function cabeceras(cfg, token) {
  const h = { apikey: cfg.anonKey, 'Content-Type': 'application/json' }
  const bearer = token ?? (cfg.anonKey.startsWith('sb_') ? null : cfg.anonKey)
  if (bearer) h.Authorization = `Bearer ${bearer}`
  return h
}

async function pedir(fetchImpl, url, opciones, timeoutMs) {
  const res = await fetchImpl(url, { ...opciones, signal: AbortSignal.timeout(timeoutMs) })
  const texto = await res.text()
  let cuerpo = null
  try {
    cuerpo = texto ? JSON.parse(texto) : null
  } catch {
    cuerpo = texto
  }
  return { status: res.status, cuerpo, headers: res.headers }
}

/** Abre el WebSocket de Realtime y espera la confirmación de la suscripción a postgres_changes. */
function probarRealtime(cfg, token, WebSocketImpl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocketImpl(
      `${cfg.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(cfg.anonKey)}&vsn=1.0.0`,
    )
    const fin = (error, valor) => {
      clearTimeout(temporizador)
      try {
        ws.close()
      } catch {
        /* ya cerrado */
      }
      if (error) reject(error)
      else resolve(valor)
    }
    const temporizador = setTimeout(() => fin(new Error('Realtime no respondió a tiempo')), cfg.timeoutMs)
    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          topic: 'realtime:healthcheck-bienestar',
          event: 'phx_join',
          ref: '1',
          payload: {
            config: { postgres_changes: [{ event: '*', schema: 'public', table: 'actividades' }] },
            access_token: token,
          },
        }),
      )
    }
    ws.onmessage = (evento) => {
      let msg
      try {
        msg = JSON.parse(typeof evento.data === 'string' ? evento.data : String(evento.data))
      } catch {
        return
      }
      if (msg.event === 'phx_reply' && msg.ref === '1') {
        if (msg.payload?.status === 'ok') fin(null, msg.payload)
        else fin(new Error(`Realtime rechazó la suscripción: ${JSON.stringify(msg.payload?.response ?? msg.payload)}`))
      }
    }
    ws.onerror = () => fin(new Error('No se pudo abrir el WebSocket de Realtime'))
  })
}

/**
 * Ejecuta todas las verificaciones. Devuelve [{nombre, ok, detalle, opcional}] sin lanzar errores.
 * fetch y WebSocket se pueden reemplazar para las pruebas (ci/healthcheck.test.mjs).
 */
export async function ejecutarHealthcheck(cfg, { fetch: fetchImpl = fetch, WebSocket: WebSocketImpl = globalThis.WebSocket } = {}) {
  const resultados = []
  const registrar = (nombre, ok, detalle, opcional = false) => resultados.push({ nombre, ok, detalle, opcional })
  const intentar = async (nombre, fn, opcional = false) => {
    try {
      const detalle = await fn()
      registrar(nombre, true, detalle, opcional)
      return true
    } catch (e) {
      registrar(nombre, false, e instanceof Error ? e.message : String(e), opcional)
      return false
    }
  }

  await intentar('Supabase Auth', async () => {
    const r = await pedir(fetchImpl, `${cfg.url}/auth/v1/health`, { headers: cabeceras(cfg) }, cfg.timeoutMs)
    if (r.status !== 200) throw new Error(`/auth/v1/health respondió ${r.status}`)
    return `${cfg.url} responde`
  })

  await intentar('RLS para usuarios anónimos', async () => {
    const r = await pedir(fetchImpl, `${cfg.url}/rest/v1/actividades?select=id&limit=1`, { headers: cabeceras(cfg) }, cfg.timeoutMs)
    if (r.status === 200 && Array.isArray(r.cuerpo) && r.cuerpo.length > 0) {
      throw new Error('el rol anónimo puede leer actividades: ejecute sql/002_rls.sql')
    }
    if (r.status === 404) throw new Error('la tabla public.actividades no existe: ejecute sql/001_esquema.sql')
    return `acceso anónimo bloqueado (HTTP ${r.status})`
  })

  let token = null
  let usuarioId = null
  await intentar('Inicio de sesión del usuario demo', async () => {
    const r = await pedir(
      fetchImpl,
      `${cfg.url}/auth/v1/token?grant_type=password`,
      { method: 'POST', headers: cabeceras(cfg), body: JSON.stringify({ email: cfg.demoEmail, password: cfg.demoPassword }) },
      cfg.timeoutMs,
    )
    if (r.status !== 200 || !r.cuerpo?.access_token) {
      const motivo = r.cuerpo?.error_description || r.cuerpo?.msg || r.cuerpo?.message || `HTTP ${r.status}`
      throw new Error(`${cfg.demoEmail}: ${motivo}. Cree los usuarios con ci/deploy-supabase.sh`)
    }
    token = r.cuerpo.access_token
    usuarioId = r.cuerpo.user?.id ?? null
    return cfg.demoEmail
  })

  if (token) {
    await intentar('Perfil y rol en public.profiles', async () => {
      const r = await pedir(
        fetchImpl,
        `${cfg.url}/rest/v1/profiles?select=role,nombre&id=eq.${usuarioId}`,
        { headers: cabeceras(cfg, token) },
        cfg.timeoutMs,
      )
      const perfil = Array.isArray(r.cuerpo) ? r.cuerpo[0] : null
      if (r.status !== 200 || !perfil) throw new Error('el usuario no tiene perfil: revise app_metadata.role y el trigger de sql/001_esquema.sql')
      return `${perfil.nombre} · rol ${perfil.role}`
    })

    await intentar('Lectura de actividades con RLS', async () => {
      const r = await pedir(
        fetchImpl,
        `${cfg.url}/rest/v1/actividades?select=id&limit=1`,
        { headers: { ...cabeceras(cfg, token), Prefer: 'count=exact' } },
        cfg.timeoutMs,
      )
      if (r.status !== 200 && r.status !== 206) throw new Error(`HTTP ${r.status}: ${JSON.stringify(r.cuerpo)}`)
      const total = (r.headers.get('content-range') ?? '').split('/')[1] ?? '?'
      return `${total} actividades visibles`
    })

    await intentar('Supabase Realtime (postgres_changes)', async () => {
      if (!WebSocketImpl) throw new Error('este Node.js no tiene WebSocket: use Node 22 o superior')
      await probarRealtime(cfg, token, WebSocketImpl)
      return 'suscripción a public.actividades aceptada'
    })

    if (cfg.apiUrl) {
      await intentar(
        'API FastAPI con token de Supabase',
        async () => {
          const r = await pedir(fetchImpl, `${cfg.apiUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } }, cfg.timeoutMs)
          if (r.status !== 200) throw new Error(`/api/auth/me respondió ${r.status}: ${r.cuerpo?.detail ?? ''} (¿AUTH_MODE=supabase y SUPABASE_URL en la API?)`)
          return `${cfg.apiUrl} · rol ${r.cuerpo.rol}`
        },
        true,
      )
    }
  }

  if (cfg.accessToken) {
    await intentar(
      `Organización "${cfg.org}"`,
      async () => {
        const h = { Authorization: `Bearer ${cfg.accessToken}` }
        const proyecto = await pedir(fetchImpl, `${cfg.managementApi}/v1/projects/${cfg.ref}`, { headers: h }, cfg.timeoutMs)
        if (proyecto.status !== 200) throw new Error(`no se pudo leer el proyecto ${cfg.ref} (HTTP ${proyecto.status})`)
        const orgs = await pedir(fetchImpl, `${cfg.managementApi}/v1/organizations`, { headers: h }, cfg.timeoutMs)
        const { organization_id: idOrg, organization_slug: slugOrg } = proyecto.cuerpo
        const org = (Array.isArray(orgs.cuerpo) ? orgs.cuerpo : []).find(
          (o) => (idOrg && (o.id === idOrg || o.slug === idOrg)) || (slugOrg && (o.slug === slugOrg || o.id === slugOrg)),
        )
        if (!org) throw new Error(`no se encontró la organización del proyecto ${cfg.ref}`)
        if (org.name.toLowerCase() !== cfg.org.toLowerCase()) {
          throw new Error(`el proyecto ${cfg.ref} está en la organización "${org.name}", no en "${cfg.org}"`)
        }
        return `proyecto ${proyecto.cuerpo.name ?? cfg.ref} (${cfg.ref}) en la organización ${org.name}`
      },
      false,
    )
  } else {
    registrar(`Organización "${cfg.org}"`, false, 'no verificada (defina SUPABASE_ACCESS_TOKEN para comprobarla)', true)
  }

  return resultados
}

export function resumen(resultados) {
  const lineas = resultados.map((r) => `  ${r.ok ? '✔' : r.opcional ? '!' : '✖'} ${r.nombre}: ${r.detalle}`)
  const fallas = resultados.filter((r) => !r.ok && !r.opcional).length
  return { texto: lineas.join('\n'), fallas }
}

async function main() {
  let cfg
  try {
    cfg = leerConfiguracion()
  } catch (e) {
    console.error(`✖ ${e.message}`)
    process.exit(e.codigo ?? 2)
  }
  console.log(`Healthcheck de Supabase · proyecto ${cfg.ref} · organización esperada: ${cfg.org}`)
  const { texto, fallas } = resumen(await ejecutarHealthcheck(cfg))
  console.log(texto)
  if (fallas) {
    console.error(`\n✖ ${fallas} verificación(es) fallaron.`)
    process.exit(1)
  }
  console.log('\n✔ Conexión con Supabase verificada.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
