import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  abierto: boolean
  onCerrar: () => void
  titulo: ReactNode
  subtitulo?: ReactNode
  children: ReactNode
  pie?: ReactNode
  ancho?: 'sm' | 'md' | 'lg' | 'xl'
}

const ANCHOS = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }

export function Modal({ abierto, onCerrar, titulo, subtitulo, children, pie, ancho = 'md' }: Props) {
  const tituloId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const cerrar = useRef(onCerrar)
  cerrar.current = onCerrar

  useEffect(() => {
    if (!abierto) return
    const previo = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cerrar.current()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    // Foco inicial en el primer campo del diálogo.
    requestAnimationFrame(() => {
      const foco = panel.current?.querySelector<HTMLElement>('input, select, textarea, [data-autofocus]')
      ;(foco ?? panel.current)?.focus()
    })
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previo?.focus?.()
    }
  }, [abierto])

  if (!abierto) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-gray-900/40" onClick={() => cerrar.current()} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className={clsx(
          'relative flex max-h-[92dvh] w-full flex-col rounded-t-xl bg-white shadow-xl sm:rounded-xl',
          ANCHOS[ancho],
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id={tituloId} className="text-base font-semibold text-gray-900">
              {titulo}
            </h2>
            {subtitulo && <p className="mt-0.5 text-sm text-gray-500">{subtitulo}</p>}
          </div>
          <button
            type="button"
            onClick={() => cerrar.current()}
            className="-m-1 rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {pie && <footer className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-3">{pie}</footer>}
      </div>
    </div>,
    document.body,
  )
}
