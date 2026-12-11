#!/usr/bin/env node
// Verificaciones locales del proyecto. Las usan los hooks de Kiro (.kiro/hooks/verificaciones.json)
// y el equipo antes de integrar cambios. Solo verifican: no modifican archivos ni datos.
//
// Uso:
//   node scripts/verificar.mjs backend    -> pruebas de la API (pytest)
//   node scripts/verificar.mjs frontend   -> verificación de tipos + pruebas (Vitest)
//   node scripts/verificar.mjs todo       -> todo lo anterior + compilación de producción
//
// Funciona en Windows, macOS y Linux. Usa el Python de backend/.venv si existe.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const backend = join(raiz, 'backend')
const frontend = join(raiz, 'frontend')
const windows = process.platform === 'win32'

function pythonDelBackend() {
  const venv = windows
    ? join(backend, '.venv', 'Scripts', 'python.exe')
    : join(backend, '.venv', 'bin', 'python')
  if (existsSync(venv)) return venv
  return windows ? 'python' : 'python3'
}

function ejecutar(titulo, comando, args, cwd, { shell = false } = {}) {
  console.log(`\n=== ${titulo} ===`)
  const r = spawnSync(comando, args, { cwd, stdio: 'inherit', shell })
  if (r.error) {
    console.error(`No se pudo ejecutar "${comando}": ${r.error.message}`)
    return false
  }
  return r.status === 0
}

function verificarBackend() {
  return ejecutar('Backend: pruebas de la API (pytest)', pythonDelBackend(), ['-m', 'pytest'], backend)
}

function npm(titulo, args) {
  if (!existsSync(join(frontend, 'node_modules'))) {
    console.error('\nFalta instalar las dependencias del frontend: ejecute "npm install" en la carpeta frontend.')
    return false
  }
  // En Windows npm es un archivo .cmd y necesita una shell.
  return ejecutar(titulo, 'npm', args, frontend, { shell: windows })
}

function verificarFrontend() {
  return npm('Frontend: verificación de tipos', ['run', 'typecheck']) && npm('Frontend: pruebas (Vitest)', ['test'])
}

const objetivo = process.argv[2] ?? 'todo'
const pasos = {
  backend: [verificarBackend],
  frontend: [verificarFrontend],
  todo: [verificarBackend, verificarFrontend, () => npm('Frontend: compilación de producción', ['run', 'build'])],
}[objetivo]

if (!pasos) {
  console.error(`Objetivo desconocido "${objetivo}". Use: backend, frontend o todo.`)
  process.exit(2)
}

let ok = true
for (const paso of pasos) ok = paso() && ok
console.log(ok ? '\nVerificación correcta.' : '\nLa verificación encontró fallos. Revise la salida anterior.')
process.exit(ok ? 0 : 1)
