import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { AlertCircle, BarChart3, Eye, EyeOff, KeyRound, LogIn } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { api } from '../../api/client'
import type { AuthConfig, UsuarioDemo } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { useAuth } from '../../hooks/useAuth'
import { DESCRIPCION_ROL, destinoTrasLogin } from '../../lib/permisos'
import { validarLogin, type ErroresLogin } from './validacion'

export function LoginPage() {
  const { estado, usuario, aviso, modo, iniciarSesion } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const pedida = (location.state as { desde?: string } | null)?.desde ?? null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [verPassword, setVerPassword] = useState(false)
  const [errores, setErrores] = useState<ErroresLogin>({})
  const [errorServidor, setErrorServidor] = useState<string | null>(null)
  const [enviando, setEnviando] = useState<string | null>(null)
  const idError = useId()

  const config = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => api.get<AuthConfig>('/api/auth/config', undefined, { anonima: true }),
    staleTime: Infinity,
    retry: 0,
  })

  if (estado === 'autenticado' && usuario) return <Navigate to={destinoTrasLogin(usuario, pedida)} replace />

  const modoDistinto = config.data && config.data.modo !== modo

  async function entrar(credenciales: { email: string; password: string }, origen: string) {
    const errs = validarLogin(credenciales)
    setErrores(errs)
    setErrorServidor(null)
    if (Object.keys(errs).length) {
      document.getElementById(errs.email ? 'login-email' : 'login-password')?.focus()
      return
    }
    setEnviando(origen)
    try {
      const yo = await iniciarSesion(credenciales.email, credenciales.password)
      navigate(destinoTrasLogin(yo, pedida), { replace: true })
    } catch (e) {
      setErrorServidor(e instanceof Error ? e.message : 'No se pudo iniciar sesión.')
      setEnviando(null)
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    void entrar({ email, password }, 'formulario')
  }

  function accesoDemo(d: UsuarioDemo) {
    setEmail(d.email)
    setPassword(d.password)
    void entrar({ email: d.email, password: d.password }, d.rol)
  }

  const mensaje = errorServidor ?? aviso

  return (
    <div className="flex min-h-dvh flex-col bg-gray-50">
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex size-11 items-center justify-center rounded-lg bg-brand-700 text-white">
              <BarChart3 className="size-6" aria-hidden />
            </div>
            <h1 className="mt-3 text-xl font-semibold text-gray-900">Bienestar al Aprendiz</h1>
            <p className="mt-1 text-sm text-gray-500">Sistema de informes trimestrales · Ingrese con su cuenta institucional</p>
          </div>

          <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-gray-900">Iniciar sesión</h2>
            {mensaje && (
              <div
                id={idError}
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{mensaje}</span>
              </div>
            )}
            {modoDistinto && (
              <p role="alert" className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                La API está configurada en modo «{config.data!.modo}» y esta interfaz en modo «{modo}». Revise
                AUTH_MODE en el backend y las variables VITE_SUPABASE_* del frontend.
              </p>
            )}

            <form className="mt-4 space-y-4" onSubmit={enviar} noValidate aria-describedby={mensaje ? idError : undefined}>
              <Field label="Correo electrónico" htmlFor="login-email" error={errores.email} requerido>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  className={clsx('input', errores.email && 'input-error')}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (errores.email) setErrores((x) => ({ ...x, email: undefined }))
                  }}
                  aria-invalid={!!errores.email}
                  aria-describedby={errores.email ? 'login-email-error' : undefined}
                  placeholder="nombre@sena.edu.co"
                  autoFocus
                />
              </Field>
              <Field label="Contraseña" htmlFor="login-password" error={errores.password} requerido>
                <div className="relative">
                  <input
                    id="login-password"
                    type={verPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className={clsx('input pr-10', errores.password && 'input-error')}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (errores.password) setErrores((x) => ({ ...x, password: undefined }))
                    }}
                    aria-invalid={!!errores.password}
                    aria-describedby={errores.password ? 'login-password-error' : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setVerPassword((v) => !v)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700"
                    aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={verPassword}
                  >
                    {verPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <Button
                type="submit"
                variante="primario"
                className="w-full"
                icono={<LogIn className="size-4" />}
                cargando={enviando === 'formulario'}
                disabled={enviando !== null}
              >
                Ingresar
              </Button>
            </form>
          </section>

          {config.data && config.data.demo.length > 0 && (
            <section className="mt-4 rounded-lg border border-gray-200 bg-white p-5 shadow-xs" aria-labelledby="demo-titulo">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-gray-500" aria-hidden />
                <h2 id="demo-titulo" className="text-sm font-semibold text-gray-900">
                  Acceso rápido de demostración
                </h2>
              </div>
              <p className="mt-1 text-xs text-gray-500">Usuarios de prueba, uno por rol. Haga clic para ingresar.</p>
              <ul className="mt-3 space-y-2">
                {config.data.demo.map((d) => (
                  <li key={d.rol}>
                    <button
                      type="button"
                      onClick={() => accesoDemo(d)}
                      disabled={enviando !== null}
                      className="w-full rounded-md border border-gray-200 px-3 py-2.5 text-left transition-colors hover:border-brand-600 hover:bg-brand-50/50 disabled:cursor-not-allowed disabled:opacity-60"
                      aria-label={`Ingresar como ${d.rol_nombre}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-gray-900">{d.rol_nombre}</span>
                        <span className="text-xs text-gray-500">
                          {enviando === d.rol ? 'Ingresando…' : d.nombre}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">{DESCRIPCION_ROL[d.rol]}</span>
                      <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 font-mono text-xs text-gray-700">
                        <span>
                          <span className="text-gray-400">usuario </span>
                          {d.email}
                        </span>
                        <span>
                          <span className="text-gray-400">clave </span>
                          {d.password}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {config.isError && !mensaje && (
            <p className="mt-4 text-center text-sm text-red-700" role="alert">
              No hay conexión con el servidor. Verifique que la API esté en ejecución.
            </p>
          )}
        </div>
      </main>
      <footer className="py-4 text-center text-xs text-gray-400">
        RETO D · Grupo 7 · {modo === 'supabase' ? 'Supabase Auth' : 'Autenticación local'}
      </footer>
    </div>
  )
}
