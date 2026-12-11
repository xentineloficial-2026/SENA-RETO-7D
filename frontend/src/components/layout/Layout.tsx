import { clsx } from 'clsx'
import { BarChart3, ClipboardList, FileText, Gauge, LogOut, Menu, Settings2, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '../../hooks/useAuth'
import { useRealtimeActivities, type CambioDatos, type EstadoTiempoReal } from '../../hooks/useRealtimeActivities'
import { SECCIONES } from '../../lib/permisos'
import { Badge } from '../ui/Badge'

const ICONOS: Record<(typeof SECCIONES)[number]['ruta'], LucideIcon> = {
  '/': BarChart3,
  '/indicadores': Gauge,
  '/actividades': ClipboardList,
  '/informes': FileText,
  '/configuracion': Settings2,
}

function Navegacion({ onNavegar }: { onNavegar?: () => void }) {
  const { puede } = useAuth()
  const visibles = SECCIONES.filter((s) => puede(s.permiso)).map((s) => ({
    to: s.ruta,
    label: s.etiqueta,
    icono: ICONOS[s.ruta],
    fin: s.ruta === '/',
  }))
  return (
    <nav className="flex flex-col gap-0.5 px-3" aria-label="Principal">
      {visibles.map(({ to, label, icono: Icono, fin }) => (
        <NavLink
          key={to}
          to={to}
          end={fin}
          onClick={onNavegar}
          className={({ isActive }) =>
            clsx(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              isActive ? 'bg-brand-50 text-brand-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
            )
          }
        >
          <Icono className="size-4.5 shrink-0" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-8 items-center justify-center rounded-md bg-brand-700 text-white">
        <BarChart3 className="size-4.5" aria-hidden />
      </div>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-gray-900">Bienestar al Aprendiz</p>
        <p className="text-xs text-gray-500">Informes trimestrales</p>
      </div>
    </div>
  )
}

const TEXTO_ESTADO: Record<EstadoTiempoReal, string> = {
  en_vivo: 'En vivo',
  conectando: 'Conectando…',
  reconectando: 'Reconectando…',
  desconectado: 'Sin conexión en vivo',
}

/** Estado de la sincronización en tiempo real (Supabase Realtime o eventos de la API). */
function IndicadorTiempoReal({ estado, ultimoCambio }: { estado: EstadoTiempoReal; ultimoCambio: CambioDatos | null }) {
  const hora = ultimoCambio ? new Date(ultimoCambio.en).toLocaleTimeString('es-CO') : null
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-gray-500"
      role="status"
      aria-live="polite"
      data-estado={estado}
      title={
        estado === 'en_vivo'
          ? `Los datos se actualizan solos cuando alguien registra o modifica información.${hora ? ` Último cambio: ${hora}.` : ''}`
          : 'Los datos se actualizarán al recuperar la conexión.'
      }
    >
      <span
        className={clsx(
          'size-2 rounded-full',
          estado === 'en_vivo' ? 'bg-brand-600' : estado === 'reconectando' ? 'bg-amber-500' : 'bg-gray-300',
        )}
        aria-hidden
      />
      {TEXTO_ESTADO[estado]}
    </span>
  )
}

function PanelUsuario({ estadoVivo, ultimoCambio }: { estadoVivo: EstadoTiempoReal; ultimoCambio: CambioDatos | null }) {
  const { usuario, cerrarSesion } = useAuth()
  const [saliendo, setSaliendo] = useState(false)
  if (!usuario) return null
  async function salir() {
    setSaliendo(true)
    await cerrarSesion()
    toast.success('Sesión cerrada.')
  }
  return (
    <div className="border-t border-gray-100 px-4 py-3">
      <IndicadorTiempoReal estado={estadoVivo} ultimoCambio={ultimoCambio} />
      <div className="mt-2.5">
        <p className="truncate text-sm font-medium text-gray-900" data-testid="usuario-nombre">
          {usuario.nombre}
        </p>
        <p className="truncate text-xs text-gray-500">{usuario.email}</p>
        <Badge tono="verde" className="mt-1.5" data-testid="usuario-rol">
          {usuario.rol_nombre}
        </Badge>
      </div>
      <button
        type="button"
        onClick={salir}
        disabled={saliendo}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
      >
        <LogOut className="size-4" aria-hidden />
        Cerrar sesión
      </button>
    </div>
  )
}

export function Layout() {
  const [menuAbierto, setMenuAbierto] = useState(false)
  const { pathname } = useLocation()
  const { estado: estadoVivo, ultimoCambio } = useRealtimeActivities()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="min-h-dvh">
      {/* Barra lateral (escritorio) */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-gray-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-gray-100 px-5">
          <Marca />
        </div>
        <div className="flex-1 overflow-y-auto py-4">
          <Navegacion />
        </div>
        <PanelUsuario estadoVivo={estadoVivo} ultimoCambio={ultimoCambio} />
      </aside>

      {/* Barra superior (móvil) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 lg:hidden">
        <Marca />
        <div className="flex items-center gap-2">
          <IndicadorTiempoReal estado={estadoVivo} ultimoCambio={ultimoCambio} />
          <button
            type="button"
            onClick={() => setMenuAbierto(true)}
            className="rounded-md p-2 text-gray-600 hover:bg-gray-100"
            aria-label="Abrir menú"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </header>

      {menuAbierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-gray-900/40" onClick={() => setMenuAbierto(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-gray-100 px-4">
              <Marca />
              <button
                type="button"
                onClick={() => setMenuAbierto(false)}
                className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100"
                aria-label="Cerrar menú"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4">
              <Navegacion onNavegar={() => setMenuAbierto(false)} />
            </div>
            <PanelUsuario estadoVivo={estadoVivo} ultimoCambio={ultimoCambio} />
          </div>
        </div>
      )}

      <main className="lg:pl-60">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export function Encabezado({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-gray-500">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  )
}
