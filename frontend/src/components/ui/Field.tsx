import { clsx } from 'clsx'
import type { ReactNode } from 'react'

interface Props {
  label: string
  htmlFor: string
  error?: string
  ayuda?: ReactNode
  requerido?: boolean
  children: ReactNode
  className?: string
}

export function Field({ label, htmlFor, error, ayuda, requerido, children, className }: Props) {
  return (
    <div className={clsx('space-y-1', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-gray-700">
        {label}
        {requerido && (
          <span className="text-red-600" aria-hidden>
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : ayuda ? (
        <p className="text-xs text-gray-500">{ayuda}</p>
      ) : null}
    </div>
  )
}
