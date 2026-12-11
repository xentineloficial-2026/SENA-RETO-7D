import { AlertCircle, Inbox, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './Button'

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {texto}
    </div>
  )
}

export function Vacio({ titulo, descripcion, accion }: { titulo: string; descripcion?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <Inbox className="size-8 text-gray-300" aria-hidden />
      <p className="mt-2 text-sm font-medium text-gray-700">{titulo}</p>
      {descripcion && <p className="mt-1 max-w-sm text-sm text-gray-500">{descripcion}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  )
}

export function ErrorCarga({ error, onReintentar }: { error: unknown; onReintentar?: () => void }) {
  const mensaje = error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center" role="alert">
      <AlertCircle className="size-8 text-red-500" aria-hidden />
      <p className="mt-2 text-sm font-medium text-gray-800">No se pudo cargar la información</p>
      <p className="mt-1 max-w-md text-sm text-gray-500">{mensaje}</p>
      {onReintentar && (
        <Button className="mt-4" onClick={onReintentar}>
          Reintentar
        </Button>
      )}
    </div>
  )
}
