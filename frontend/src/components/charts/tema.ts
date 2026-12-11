// Tokens de los gráficos: un solo color de acento para las marcas y grises recesivos para la estructura.
export const COLOR_MARCA = '#39a900'
export const COLOR_MARCA_HOVER = '#276f0b'
export const COLOR_GRID = '#e7e7e7'
export const COLOR_EJE = '#c2c2c2'
export const COLOR_TEXTO = '#666666'
export const COLOR_TEXTO_FUERTE = '#191919'

export const EJE_TICK = { fill: COLOR_TEXTO, fontSize: 12 }

export type Metrica = 'aprendices' | 'actividades' | 'fichas'

export const METRICAS: { valor: Metrica; etiqueta: string }[] = [
  { valor: 'aprendices', etiqueta: 'Aprendices' },
  { valor: 'actividades', etiqueta: 'Actividades' },
  { valor: 'fichas', etiqueta: 'Fichas' },
]
