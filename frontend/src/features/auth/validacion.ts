export interface CredencialesLogin {
  email: string
  password: string
}

export type ErroresLogin = Partial<Record<keyof CredencialesLogin, string>>

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Validación del formulario de inicio de sesión (antes de llamar al servidor). */
export function validarLogin({ email, password }: CredencialesLogin): ErroresLogin {
  const errores: ErroresLogin = {}
  const correo = email.trim()
  if (!correo) errores.email = 'Ingrese su correo electrónico.'
  else if (correo.length > 255 || !CORREO.test(correo)) errores.email = 'Ingrese un correo electrónico válido.'
  if (!password) errores.password = 'Ingrese su contraseña.'
  else if (password.length > 200) errores.password = 'La contraseña es demasiado larga.'
  return errores
}
