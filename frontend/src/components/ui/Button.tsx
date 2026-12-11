import { clsx } from 'clsx'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

type Variante = 'primario' | 'secundario' | 'peligro' | 'fantasma'
type Tamano = 'sm' | 'md'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamano?: Tamano
  icono?: ReactNode
  cargando?: boolean
}

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-brand-700 text-white hover:bg-brand-800 shadow-xs',
  secundario: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 shadow-xs',
  peligro: 'bg-red-600 text-white hover:bg-red-700 shadow-xs',
  fantasma: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
}

export function Button({
  variante = 'secundario',
  tamano = 'md',
  icono,
  cargando,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-60',
        tamano === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-sm',
        VARIANTES[variante],
        className,
      )}
      {...rest}
    >
      {cargando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icono}
      {children}
    </button>
  )
}
