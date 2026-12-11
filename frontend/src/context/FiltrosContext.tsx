import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Filtros } from '../api/types'

const VACIOS: Filtros = { anio: null, trimestre: null, dimension_id: null, coordinacion_id: null }
const CLAVE = 'bienestar.filtros'

interface Ctx {
  filtros: Filtros
  setFiltro: <K extends keyof Filtros>(clave: K, valor: Filtros[K]) => void
  setFiltros: (parcial: Partial<Filtros>) => void
  limpiar: () => void
  activos: number
}

const FiltrosContext = createContext<Ctx | null>(null)

function leerGuardados(): Filtros {
  try {
    const raw = sessionStorage.getItem(CLAVE)
    return raw ? { ...VACIOS, ...JSON.parse(raw) } : VACIOS
  } catch {
    return VACIOS
  }
}

/** Filtros globales compartidos por Dashboard, Indicadores y Actividades. */
export function FiltrosProvider({ children }: { children: ReactNode }) {
  const [filtros, setState] = useState<Filtros>(leerGuardados)

  const guardar = useCallback((f: Filtros) => {
    setState(f)
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(f))
    } catch {
      /* almacenamiento no disponible: se mantiene solo en memoria */
    }
  }, [])

  const setFiltros = useCallback((parcial: Partial<Filtros>) => guardar({ ...filtros, ...parcial }), [filtros, guardar])
  const setFiltro = useCallback(
    <K extends keyof Filtros>(clave: K, valor: Filtros[K]) => guardar({ ...filtros, [clave]: valor }),
    [filtros, guardar],
  )
  const limpiar = useCallback(() => guardar(VACIOS), [guardar])
  const activos = Object.values(filtros).filter((v) => v !== null).length

  const value = useMemo(
    () => ({ filtros, setFiltro, setFiltros, limpiar, activos }),
    [filtros, setFiltro, setFiltros, limpiar, activos],
  )
  return <FiltrosContext.Provider value={value}>{children}</FiltrosContext.Provider>
}

export function useFiltros() {
  const ctx = useContext(FiltrosContext)
  if (!ctx) throw new Error('useFiltros debe usarse dentro de FiltrosProvider')
  return ctx
}
