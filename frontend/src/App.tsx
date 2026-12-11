import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { Layout } from './components/layout/Layout'
import { Cargando } from './components/ui/Feedback'
import { FiltrosProvider } from './context/FiltrosContext'

// Cada módulo se carga bajo demanda (los gráficos y exportadores no bloquean el arranque).
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const IndicadoresPage = lazy(() => import('./features/indicadores/IndicadoresPage').then((m) => ({ default: m.IndicadoresPage })))
const ActividadesPage = lazy(() => import('./features/actividades/ActividadesPage').then((m) => ({ default: m.ActividadesPage })))
const InformesPage = lazy(() => import('./features/informes/InformesPage').then((m) => ({ default: m.InformesPage })))
const ConfiguracionPage = lazy(() =>
  import('./features/configuracion/ConfiguracionPage').then((m) => ({ default: m.ConfiguracionPage })),
)

const conCarga = (pagina: ReactNode) => <Suspense fallback={<Cargando />}>{pagina}</Suspense>

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <FiltrosProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={conCarga(<DashboardPage />)} />
              <Route path="indicadores" element={conCarga(<IndicadoresPage />)} />
              <Route path="actividades" element={conCarga(<ActividadesPage />)} />
              <Route path="informes" element={conCarga(<InformesPage />)} />
              <Route path="configuracion" element={conCarga(<ConfiguracionPage />)} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </FiltrosProvider>
      <Toaster position="top-center" richColors closeButton />
    </QueryClientProvider>
  )
}
