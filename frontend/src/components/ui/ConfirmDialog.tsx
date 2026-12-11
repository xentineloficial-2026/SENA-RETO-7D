import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'

interface Props {
  abierto: boolean
  titulo: string
  mensaje: ReactNode
  textoConfirmar?: string
  cargando?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

export function ConfirmDialog({ abierto, titulo, mensaje, textoConfirmar = 'Eliminar', cargando, onConfirmar, onCancelar }: Props) {
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCancelar}
      titulo={titulo}
      ancho="sm"
      pie={
        <>
          <Button onClick={onCancelar} data-autofocus>
            Cancelar
          </Button>
          <Button variante="peligro" onClick={onConfirmar} cargando={cargando}>
            {textoConfirmar}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden />
        <div className="text-sm text-gray-700">{mensaje}</div>
      </div>
    </Modal>
  )
}
