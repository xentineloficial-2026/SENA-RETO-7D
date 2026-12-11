import { clsx } from 'clsx'
import { BarChart3, ClipboardList, FileText, Gauge, Menu, Settings2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'

const NAV = [
  { to: '/', label: 'Dashboard', icono: BarChart3, fin: true },
  { to: '/indicadores', label: 'Indicadores', icono: Gauge },
  { to: '/actividades', label: 'Actividades', icono: ClipboardList },
  { to: '/informes', label: 'Informes trimestrales', icono: FileText },
  { to: '/configuracion', label: 'Metas y catálogos', icono: Settings2 },
]

function Navegacion({ onNavegar }: { onNavegar?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5 px-3" aria-label="Principal">
      {NAV.map(({ to, label, icono: Icono, fin }) => (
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

export function Layout() {
  const [menuAbierto, setMenuAbierto] = useState(false)
  const { pathname } = useLocation()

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
        <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-400">RETO D · Grupo 7</p>
      </aside>

      {/* Barra superior (móvil) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 lg:hidden">
        <Marca />
        <button
          type="button"
          onClick={() => setMenuAbierto(true)}
          className="rounded-md p-2 text-gray-600 hover:bg-gray-100"
          aria-label="Abrir menú"
        >
          <Menu className="size-5" />
        </button>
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
            <div className="py-4">
              <Navegacion onNavegar={() => setMenuAbierto(false)} />
            </div>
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
