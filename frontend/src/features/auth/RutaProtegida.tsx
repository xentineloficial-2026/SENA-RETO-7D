import { ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Cargando } from '../../components/ui/Feedback'
import { useAuth } from '../../hooks/useAuth'
import { rutaInicio, type Permiso } from '../../lib/permisos'

/** Exige sesión iniciada; si no la hay, envía al login recordando la ruta pedida. */
export function RequiereSesion({ children }: { children: ReactNode }) {
  const { estado } = useAuth()
  const location = useLocation()
  if (estado === 'cargando') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Cargando texto="Verificando la sesión…" />
      </div>
    )
  }
  if (estado === 'anonimo') {
    return <Navigate to="/login" replace state={{ desde: location.pathname + location.search }} />
  }
  return <>{children}</>
}

/** Exige un permiso del rol; si falta, muestra "Acceso restringido" (la API también lo rechaza con 403). */
export function RequierePermiso({ permiso, children }: { permiso: Permiso; children: ReactNode }) {
  const { puede } = useAuth()
  return puede(permiso) ? <>{children}</> : <SinAcceso />
}

/** La raíz "/" es el dashboard; los roles sin dashboard van a su página de inicio. */
export function InicioSegunRol({ children }: { children: ReactNode }) {
  const { usuario, puede } = useAuth()
  if (usuario && !puede('dashboard.ver')) return <Navigate to={rutaInicio(usuario.rol)} replace />
  return <>{children}</>
}

export function SinAcceso() {
  const { usuario } = useAuth()
  return (
    <div className="mx-auto mt-10 max-w-md rounded-lg border border-gray-200 bg-white p-6 text-center shadow-xs" role="alert">
      <ShieldAlert className="mx-auto size-8 text-amber-600" aria-hidden />
      <h1 className="mt-3 text-lg font-semibold text-gray-900">Acceso restringido</h1>
      <p className="mt-1 text-sm text-gray-600">
        Su rol{usuario ? ` (${usuario.rol_nombre})` : ''} no tiene permiso para ver esta sección.
      </p>
      {usuario && (
        <Link
          to={rutaInicio(usuario.rol)}
          className="mt-4 inline-flex h-9 items-center rounded-md bg-brand-700 px-3.5 text-sm font-medium text-white hover:bg-brand-800"
        >
          Ir a mi página de inicio
        </Link>
      )}
    </div>
  )
}
