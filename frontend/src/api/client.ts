export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const BASE = API_BASE

type ObtenerToken = () => string | null | Promise<string | null>

let obtenerToken: ObtenerToken = () => null
let alExpirarSesion: (mensaje: string) => void = () => {}

/**
 * Conecta el cliente HTTP con la sesión (lo hace useAuth): cada petición lleva el token vigente y,
 * si la API responde 401 a una petición autenticada, la sesión se cierra con el mensaje recibido.
 */
export function configurarSesionHttp(opciones: { token: ObtenerToken; alExpirar: (mensaje: string) => void }) {
  obtenerToken = opciones.token
  alExpirarSesion = opciones.alExpirar
}

/** Error devuelto por la API con el formato {detail, errors: {campo: mensaje}}. */
export class ApiError extends Error {
  status: number
  errors: Record<string, string>

  constructor(status: number, message: string, errors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

type Params = Record<string, string | number | boolean | null | undefined>

export function toQuery(params: Params = {}): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

interface Opciones {
  /** Token explícito (por ejemplo, el recién emitido por Supabase antes de guardarse la sesión). */
  token?: string | null
  /** No adjuntar el token de la sesión (login y configuración pública). */
  anonima?: boolean
}

async function request<T>(method: string, path: string, body?: unknown, params?: Params, opciones: Opciones = {}): Promise<T> {
  const token = opciones.anonima ? null : (opciones.token ?? (await obtenerToken()))
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`${BASE}${path}${toQuery(params)}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'No hay conexión con el servidor. Verifique que la API esté en ejecución.')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : `Error ${res.status} en la solicitud.`
    if (res.status === 401 && token && opciones.token === undefined) alExpirarSesion(detail)
    throw new ApiError(res.status, detail, data?.errors ?? {})
  }
  return data as T
}

export const api = {
  get: <T>(path: string, params?: Params, opciones?: Opciones) => request<T>('GET', path, undefined, params, opciones),
  post: <T>(path: string, body: unknown, opciones?: Opciones) => request<T>('POST', path, body, undefined, opciones),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: (path: string) => request<void>('DELETE', path),
}
