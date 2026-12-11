import { clsx } from 'clsx'
import type { ReactNode } from 'react'

type Tono = 'gris' | 'verde' | 'ambar' | 'rojo' | 'azul'

const TONOS: Record<Tono, string> = {
  gris: 'bg-gray-100 text-gray-700 ring-gray-200',
  verde: 'bg-brand-50 text-brand-800 ring-brand-200',
  ambar: 'bg-amber-50 text-amber-800 ring-amber-200',
  rojo: 'bg-red-50 text-red-700 ring-red-200',
  azul: 'bg-sky-50 text-sky-800 ring-sky-200',
}

export function Badge({
  tono = 'gris',
  children,
  className,
  ...rest
}: { tono?: Tono; children: ReactNode; className?: string; 'data-testid'?: string }) {
  return (
    <span
      {...rest}
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONOS[tono],
        className,
      )}
    >
      {children}
    </span>
  )
}
