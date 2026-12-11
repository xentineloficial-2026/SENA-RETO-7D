import { clsx } from 'clsx'
import { Plus, Save } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../../api/client'
import { useCatalogos, useCrearCoordinacion, useCrearPrograma, useGuardarMetas, useMetas, usePeriodos } from '../../api/hooks'
import type { Meta } from '../../api/types'
import { Encabezado } from '../../components/layout/Layout'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field } from '../../components/ui/Field'
import { Cargando, ErrorCarga } from '../../components/ui/Feedback'
import { Segmented } from '../../components/ui/Segmented'
import { fmtNum } from '../../lib/format'

const NIVELES = ['Auxiliar', 'Operario', 'Técnico', 'Tecnólogo', 'Especialización tecnológica']

export function ConfiguracionPage() {
  const [pestana, setPestana] = useState<'metas' | 'catalogos'>('metas')
  return (
    <>
      <Encabezado
        titulo="Metas y catálogos"
        descripcion="Metas trimestrales por dimensión (insumo del indicador de cumplimiento) y catálogos institucionales."
        acciones={
          <Segmented
            etiqueta="Sección"
            tamano="md"
            valor={pestana}
            onCambio={setPestana}
            opciones={[
              { valor: 'metas', etiqueta: 'Metas' },
              { valor: 'catalogos', etiqueta: 'Coordinaciones y programas' },
            ]}
          />
        }
      />
      {pestana === 'metas' ? <EditorMetas /> : <Catalogos />}
    </>
  )
}

type Celdas = Record<string, { act: string; apr: string }>
const clave = (dim: number, t: number) => `${dim}-${t}`

function EditorMetas() {
  const { data: per } = usePeriodos()
  const [anio, setAnio] = useState<number>(new Date().getFullYear())
  const { data: metas, isLoading, error, refetch } = useMetas(anio)
  const guardar = useGuardarMetas(anio)
  const [celdas, setCeldas] = useState<Celdas>({})

  useEffect(() => {
    if (!metas) return
    setCeldas(
      Object.fromEntries(
        metas.map((m) => [clave(m.dimension_id, m.trimestre), { act: String(m.meta_actividades), apr: String(m.meta_aprendices) }]),
      ),
    )
  }, [metas])

  const dimensiones = useMemo(() => {
    const vistas = new Map<number, string>()
    metas?.forEach((m) => vistas.set(m.dimension_id, m.dimension))
    return [...vistas.entries()]
  }, [metas])

  const invalida = (v: string) => !/^\d+$/.test(v)
  const hayErrores = Object.values(celdas).some((c) => invalida(c.act) || invalida(c.apr))
  const cambios = metas?.some((m) => {
    const c = celdas[clave(m.dimension_id, m.trimestre)]
    return c && (c.act !== String(m.meta_actividades) || c.apr !== String(m.meta_aprendices))
  })

  const set = (k: string, campo: 'act' | 'apr', v: string) => setCeldas((c) => ({ ...c, [k]: { ...c[k], [campo]: v.trim() } }))
  const suma = (dim: number, campo: 'act' | 'apr') =>
    [1, 2, 3, 4].reduce((s, t) => s + (Number(celdas[clave(dim, t)]?.[campo]) || 0), 0)

  async function enviar() {
    if (hayErrores) {
      toast.error('Las metas deben ser números enteros mayores o iguales a 0.')
      return
    }
    const datos: Omit<Meta, 'anio' | 'dimension'>[] = Object.entries(celdas).map(([k, v]) => {
      const [dim, t] = k.split('-').map(Number)
      return { dimension_id: dim, trimestre: t, meta_actividades: Number(v.act), meta_aprendices: Number(v.apr) }
    })
    try {
      await guardar.mutateAsync(datos)
      toast.success(`Metas ${anio} guardadas. El cumplimiento se recalculó.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron guardar las metas.')
    }
  }

  const anios = per ? [...new Set([...per.anios, anio + 1])].sort((a, b) => b - a) : [anio]

  return (
    <Card
      titulo="Metas trimestrales por dimensión"
      subtitulo="En cada trimestre: número de actividades / número de aprendices a impactar"
      sinPadding
      acciones={
        <>
          <label htmlFor="metas-anio" className="sr-only">
            Año
          </label>
          <select id="metas-anio" className="input w-28 py-1.5" value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {anios.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <Button
            variante="primario"
            icono={<Save className="size-4" />}
            onClick={enviar}
            cargando={guardar.isPending}
            disabled={!cambios || hayErrores}
          >
            Guardar metas
          </Button>
        </>
      }
    >
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <ErrorCarga error={error} onReintentar={refetch} />
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base [&_td]:align-middle">
            <thead>
              <tr>
                <th>Dimensión</th>
                {[1, 2, 3, 4].map((t) => (
                  <th key={t} className="text-center">
                    Q{t}
                    <span className="block text-[10px] font-normal tracking-normal normal-case">actividades / aprendices</span>
                  </th>
                ))}
                <th className="num">Total año</th>
              </tr>
            </thead>
            <tbody>
              {dimensiones.map(([id, nombre]) => (
                <tr key={id}>
                  <td className="font-medium text-gray-900">{nombre}</td>
                  {[1, 2, 3, 4].map((t) => {
                    const k = clave(id, t)
                    const c = celdas[k] ?? { act: '0', apr: '0' }
                    return (
                      <td key={t}>
                        <div className="flex items-center justify-center gap-1">
                          <input
                            aria-label={`${nombre} Q${t} meta de actividades`}
                            inputMode="numeric"
                            className={clsx('input w-14 px-2 py-1 text-right tabular-nums', invalida(c.act) && 'input-error')}
                            value={c.act}
                            onChange={(e) => set(k, 'act', e.target.value)}
                          />
                          <span className="text-gray-300">/</span>
                          <input
                            aria-label={`${nombre} Q${t} meta de aprendices`}
                            inputMode="numeric"
                            className={clsx('input w-20 px-2 py-1 text-right tabular-nums', invalida(c.apr) && 'input-error')}
                            value={c.apr}
                            onChange={(e) => set(k, 'apr', e.target.value)}
                          />
                        </div>
                      </td>
                    )
                  })}
                  <td className="num font-medium">
                    {fmtNum(suma(id, 'act'))} / {fmtNum(suma(id, 'apr'))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function Catalogos() {
  const { data: cat, isLoading, error, refetch } = useCatalogos()
  const crearCoord = useCrearCoordinacion()
  const crearProg = useCrearPrograma()
  const [nombreCoord, setNombreCoord] = useState('')
  const [errCoord, setErrCoord] = useState<string>()
  const [prog, setProg] = useState({ nombre: '', nivel: 'Técnico', coordinacion_id: '' })
  const [errProg, setErrProg] = useState<Record<string, string>>({})

  async function agregarCoordinacion(e: FormEvent) {
    e.preventDefault()
    const nombre = nombreCoord.replace(/\s+/g, ' ').trim()
    if (nombre.length < 5) return setErrCoord('Debe tener al menos 5 caracteres.')
    try {
      await crearCoord.mutateAsync(nombre)
      toast.success('Coordinación agregada.')
      setNombreCoord('')
      setErrCoord(undefined)
    } catch (err) {
      setErrCoord(err instanceof ApiError ? (err.errors.nombre ?? err.message) : 'No se pudo guardar.')
    }
  }

  async function agregarPrograma(e: FormEvent) {
    e.preventDefault()
    const nombre = prog.nombre.replace(/\s+/g, ' ').trim()
    const errs: Record<string, string> = {}
    if (nombre.length < 5) errs.nombre = 'Debe tener al menos 5 caracteres.'
    if (!prog.coordinacion_id) errs.coordinacion_id = 'Seleccione la coordinación.'
    setErrProg(errs)
    if (Object.keys(errs).length) return
    try {
      await crearProg.mutateAsync({ nombre, nivel: prog.nivel, coordinacion_id: Number(prog.coordinacion_id) })
      toast.success('Programa de formación agregado.')
      setProg((p) => ({ ...p, nombre: '' }))
    } catch (err) {
      setErrProg(err instanceof ApiError ? err.errors : { nombre: 'No se pudo guardar.' })
    }
  }

  if (isLoading) return <Cargando />
  if (error || !cat) return <ErrorCarga error={error} onReintentar={refetch} />

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card titulo="Coordinaciones y programas de formación" subtitulo={`${cat.coordinaciones.length} coordinaciones · ${cat.programas.length} programas`} sinPadding>
        <ul className="divide-y divide-gray-100">
          {cat.coordinaciones.map((c) => {
            const programas = cat.programas.filter((p) => p.coordinacion_id === c.id)
            return (
              <li key={c.id} className="px-4 py-3">
                <p className="text-sm font-semibold text-gray-900">{c.nombre}</p>
                {programas.length ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {programas.map((p) => (
                      <li key={p.id}>
                        <Badge>
                          {p.nombre} <span className="text-gray-400">· {p.nivel}</span>
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-gray-500">Sin programas registrados.</p>
                )}
              </li>
            )
          })}
        </ul>
        <div className="border-t border-gray-100 px-4 py-3">
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Dimensiones</p>
          <ul className="mt-1.5 space-y-1 text-sm">
            {cat.dimensiones.map((d) => (
              <li key={d.id}>
                <span className="font-medium text-gray-900">{d.nombre}:</span> <span className="text-gray-600">{d.descripcion}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs font-semibold tracking-wide text-gray-500 uppercase">Tipos de actividad</p>
          <p className="mt-1 text-sm text-gray-700">{cat.tipos_actividad.map((t) => t.nombre).join(' · ')}</p>
        </div>
      </Card>

      <div className="space-y-4">
        <Card titulo="Agregar coordinación">
          <form onSubmit={agregarCoordinacion} className="space-y-3" noValidate>
            <Field label="Nombre" htmlFor="coord-nombre" error={errCoord} requerido>
              <input
                id="coord-nombre"
                className={clsx('input', errCoord && 'input-error')}
                value={nombreCoord}
                maxLength={120}
                onChange={(e) => setNombreCoord(e.target.value)}
                placeholder="Ej.: Coordinación Académica de Construcción"
              />
            </Field>
            <Button type="submit" icono={<Plus className="size-4" />} cargando={crearCoord.isPending}>
              Agregar
            </Button>
          </form>
        </Card>
        <Card titulo="Agregar programa de formación">
          <form onSubmit={agregarPrograma} className="space-y-3" noValidate>
            <Field label="Coordinación" htmlFor="prog-coord" error={errProg.coordinacion_id} requerido>
              <select
                id="prog-coord"
                className={clsx('input', errProg.coordinacion_id && 'input-error')}
                value={prog.coordinacion_id}
                onChange={(e) => setProg((p) => ({ ...p, coordinacion_id: e.target.value }))}
              >
                <option value="">Seleccione…</option>
                {cat.coordinaciones.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nombre del programa" htmlFor="prog-nombre" error={errProg.nombre} requerido>
              <input
                id="prog-nombre"
                className={clsx('input', errProg.nombre && 'input-error')}
                value={prog.nombre}
                maxLength={150}
                onChange={(e) => setProg((p) => ({ ...p, nombre: e.target.value }))}
                placeholder="Ej.: Construcción de Edificaciones"
              />
            </Field>
            <Field label="Nivel" htmlFor="prog-nivel" error={errProg.nivel}>
              <select id="prog-nivel" className="input" value={prog.nivel} onChange={(e) => setProg((p) => ({ ...p, nivel: e.target.value }))}>
                {NIVELES.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Field>
            <Button type="submit" icono={<Plus className="size-4" />} cargando={crearProg.isPending}>
              Agregar
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
