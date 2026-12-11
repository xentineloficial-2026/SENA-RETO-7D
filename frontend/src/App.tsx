import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { Layout } from './components/layout/Layout'
import { Cargando } from './components/ui/Feedback'
import { FiltrosProvider } from './context/FiltrosContext'
import { LoginPage } from './features/auth/LoginPage'
import { InicioSegunRol, RequierePermiso, RequiereSesion } from './features/auth/RutaProtegida'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { rutaInicio, type Permiso } from './lib/permisos'

// Cada módulo se carga bajo demanda (los gráficos y exportadores no bloquean el arranque).
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const IndicadoresPage = lazy(() => import('./features/indicadores/IndicadoresPage').then((m) => ({ default: m.IndicadoresPage })))
const ActividadesPage = lazy(() => import('./features/actividades/ActividadesPage').then((m) => ({ default: m.ActividadesPage })))
const InformesPage = lazy(() => import('./features/informes/InformesPage').then((m) => ({ default: m.InformesPage })))
const ConfiguracionPage = lazy(() =>
  import('./features/configuracion/ConfiguracionPage').then((m) => ({ default: m.ConfiguracionPage })),
)

const conCarga = (pagina: ReactNode) => <Suspense fallback={<Cargando />}>{pagina}</Suspense>

/** Página protegida: exige el permiso del rol y carga el módulo bajo demanda. */
const protegida = (permiso: Permiso, pagina: ReactNode) => <RequierePermiso permiso={permiso}>{conCarga(pagina)}</RequierePermiso>

/** Los filtros se reinician al cambiar de usuario. */
function FiltrosPorUsuario({ children }: { children: ReactNode }) {
  const { usuario } = useAuth()
  return <FiltrosProvider key={usuario?.id ?? 'anonimo'}>{children}</FiltrosProvider>
}

function RutaDesconocida() {
  const { usuario } = useAuth()
  return <Navigate to={usuario ? rutaInicio(usuario.rol) : '/login'} replace />
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FiltrosPorUsuario>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <RequiereSesion>
                    <Layout />
                  </RequiereSesion>
                }
              >
                <Route index element={<InicioSegunRol>{protegida('dashboard.ver', <DashboardPage />)}</InicioSegunRol>} />
                <Route path="indicadores" element={protegida('indicadores.ver', <IndicadoresPage />)} />
                <Route path="actividades" element={protegida('actividades.ver', <ActividadesPage />)} />
                <Route path="informes" element={protegida('informes.ver', <InformesPage />)} />
                <Route path="configuracion" element={protegida('configuracion.editar', <ConfiguracionPage />)} />
                <Route path="*" element={<RutaDesconocida />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </FiltrosPorUsuario>
      </AuthProvider>
      <Toaster position="top-center" richColors closeButton />
    </QueryClientProvider>
  )
}
