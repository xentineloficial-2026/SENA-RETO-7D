import { useSyncExternalStore } from 'react'

const CONSULTA = '(max-width: 640px)'

function suscribir(cb: () => void) {
  const mq = window.matchMedia(CONSULTA)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

/** true en pantallas angostas (móvil), para compactar los ejes de los gráficos. */
export function useAngosto(): boolean {
  return useSyncExternalStore(suscribir, () => window.matchMedia(CONSULTA).matches, () => false)
}
