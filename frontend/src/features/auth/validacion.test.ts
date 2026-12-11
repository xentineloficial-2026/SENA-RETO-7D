import { describe, expect, it } from 'vitest'
import { validarLogin } from './validacion'

describe('validación del formulario de login', () => {
  it('exige correo y contraseña', () => {
    expect(validarLogin({ email: '  ', password: '' })).toEqual({
      email: 'Ingrese su correo electrónico.',
      password: 'Ingrese su contraseña.',
    })
  })

  it('rechaza correos con formato inválido', () => {
    for (const email of ['laura', 'laura@', '@sena.edu.co', 'laura@sena', 'la ura@sena.edu.co']) {
      expect(validarLogin({ email, password: 'x' }).email, email).toBe('Ingrese un correo electrónico válido.')
    }
  })

  it('acepta credenciales bien formadas (ignora espacios alrededor del correo)', () => {
    expect(validarLogin({ email: ' coordinador.demo@example.com ', password: 'Bienestar2026!' })).toEqual({})
  })

  it('limita la longitud de la contraseña', () => {
    expect(validarLogin({ email: 'a@b.co', password: 'x'.repeat(201) }).password).toBe('La contraseña es demasiado larga.')
  })
})
