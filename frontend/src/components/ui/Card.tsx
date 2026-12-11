import { clsx } from 'clsx'
import type { ReactNode } from 'react'

interface Props {
  titulo?: ReactNode
  subtitulo?: ReactNode
  acciones?: ReactNode
  children: ReactNode
  className?: string
  sinPadding?: boolean
}

export function Card({ titulo, subtitulo, acciones, children, className, sinPadding }: Props) {
  return (
    <section className={clsx('min-w-0 rounded-lg border border-gray-200 bg-white shadow-xs', className)}>
      {(titulo || acciones) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
          <div className="min-w-0">
            {titulo && <h2 className="text-sm font-semibold text-gray-900">{titulo}</h2>}
            {subtitulo && <p className="mt-0.5 text-xs text-gray-500">{subtitulo}</p>}
          </div>
          {acciones && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{acciones}</div>}
        </header>
      )}
      <div className={sinPadding ? '' : 'p-4'}>{children}</div>
    </section>
  )
}
