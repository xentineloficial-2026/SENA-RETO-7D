import { clsx } from 'clsx'
import { CalendarCheck2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../../api/client'
import { useCatalogos, useGuardarActividad } from '../../api/hooks'
import type { Actividad } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Cargando } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { hoyISO, trimestreDe } from '../../lib/periodos'
import { EditorCobertura } from './EditorCobertura'
import { aActividadIn, nuevaFila, validarActividad, type Errores, type FormActividad } from './validacion'

interface Props {
  abierto: boolean
  actividad?: Actividad | null
  onCerrar: () => void
  onGuardada?: (a: Actividad) => void
}

function inicial(a?: Actividad | null): FormActividad {
  if (!a) {
    return {
      nombre: '',
      objetivo: '',
      dimension_id: '',
      tipo_actividad_id: '',
      fecha: hoyISO(),
      responsable: '',
      lugar: '',
      coberturas: [nuevaFila()],
    }
  }
  return {
    nombre: a.nombre,
    objetivo: a.objetivo,
    dimension_id: String(a.dimension_id),
    tipo_actividad_id: String(a.tipo_actividad_id),
    fecha: a.fecha,
    responsable: a.responsable ?? '',
    lugar: a.lugar ?? '',
    coberturas: a.coberturas.map((c) =>
      nuevaFila({
        coordinacion_id: String(c.coordinacion_id),
        programa_id: String(c.programa_id),
        aprendices: String(c.aprendices),
        fichas: String(c.fichas),
      }),
    ),
  }
}

/** HU-01 + HU-02: registro y edición de una actividad con su población impactada. */
export function FormularioActividad({ abierto, actividad, onCerrar, onGuardada }: Props) {
  const { data: cat, isLoading } = useCatalogos()
  const guardar = useGuardarActividad()
  const [form, setForm] = useState<FormActividad>(() => inicial(actividad))
  const [errores, setErrores] = useState<Errores>({})
  const [intentado, setIntentado] = useState(false)

  useEffect(() => {
    if (abierto) {
      setForm(inicial(actividad))
      setErrores({})
      setIntentado(false)
    }
  }, [abierto, actividad])

  // Tras el primer intento de guardado, la validación se recalcula mientras el usuario corrige.
  useEffect(() => {
    if (intentado) setErrores(validarActividad(form))
  }, [form, intentado])

  const set = <K extends keyof FormActividad>(k: K, v: FormActividad[K]) => setForm((f) => ({ ...f, [k]: v }))
  const trimestre = trimestreDe(form.fecha)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setIntentado(true)
    const errs = validarActividad(form)
    setErrores(errs)
    if (Object.keys(errs).length) {
      toast.error('Revise los campos marcados en rojo.')
      return
    }
    try {
      const guardada = await guardar.mutateAsync({ id: actividad?.id, datos: aActividadIn(form) })
      toast.success(actividad ? 'Actividad actualizada.' : 'Actividad registrada.', {
        description: `${guardada.nombre} · ${guardada.periodo} · ${guardada.total_aprendices} aprendices`,
      })
      onGuardada?.(guardada)
      onCerrar()
    } catch (err) {
      if (err instanceof ApiError) {
        setErrores(err.errors)
        toast.error(err.message)
      } else {
        toast.error('No se pudo guardar la actividad.')
      }
    }
  }

  const input = (campo: string) => clsx('input', errores[campo] && 'input-error')

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      ancho="lg"
      titulo={actividad ? 'Editar actividad' : 'Registrar actividad'}
      subtitulo="Los campos marcados con * son obligatorios."
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-actividad" cargando={guardar.isPending}>
            {actividad ? 'Guardar cambios' : 'Registrar actividad'}
          </Button>
        </>
      }
    >
      {isLoading || !cat ? (
        <Cargando texto="Cargando catálogos…" />
      ) : (
        <form id="form-actividad" onSubmit={enviar} noValidate className="space-y-6">
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-gray-900">1. Datos de la actividad</h3>
            <Field
              label="Nombre de la actividad"
              htmlFor="act-nombre"
              requerido
              error={errores.nombre}
              ayuda={`${form.nombre.length}/150 caracteres`}
            >
              <input
                id="act-nombre"
                className={input('nombre')}
                value={form.nombre}
                maxLength={150}
                onChange={(e) => set('nombre', e.target.value)}
                placeholder="Ej.: Taller de manejo del estrés"
                aria-invalid={!!errores.nombre}
              />
            </Field>
            <Field
              label="Objetivo"
              htmlFor="act-objetivo"
              requerido
              error={errores.objetivo}
              ayuda={`${form.objetivo.length}/1000 caracteres`}
            >
              <textarea
                id="act-objetivo"
                rows={3}
                className={input('objetivo')}
                value={form.objetivo}
                maxLength={1000}
                onChange={(e) => set('objetivo', e.target.value)}
                placeholder="¿Qué se busca lograr con la actividad?"
                aria-invalid={!!errores.objetivo}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Dimensión" htmlFor="act-dimension" requerido error={errores.dimension_id}>
                <select
                  id="act-dimension"
                  className={input('dimension_id')}
                  value={form.dimension_id}
                  onChange={(e) => set('dimension_id', e.target.value)}
                >
                  <option value="">Seleccione…</option>
                  {cat.dimensiones.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Tipo de actividad" htmlFor="act-tipo" requerido error={errores.tipo_actividad_id}>
                <select
                  id="act-tipo"
                  className={input('tipo_actividad_id')}
                  value={form.tipo_actividad_id}
                  onChange={(e) => set('tipo_actividad_id', e.target.value)}
                >
                  <option value="">Seleccione…</option>
                  {cat.tipos_actividad.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Fecha de realización"
                htmlFor="act-fecha"
                requerido
                error={errores.fecha}
                ayuda={
                  trimestre ? (
                    <span className="inline-flex items-center gap-1 text-brand-800">
                      <CalendarCheck2 className="size-3.5 shrink-0" aria-hidden />
                      <span>
                        Periodo: <strong>Q{trimestre}</strong> de <strong>{form.fecha.slice(0, 4)}</strong> (calculado
                        automáticamente)
                      </span>
                    </span>
                  ) : undefined
                }
              >
                <input
                  id="act-fecha"
                  type="date"
                  className={input('fecha')}
                  value={form.fecha}
                  max={hoyISO()}
                  min="2000-01-01"
                  onChange={(e) => set('fecha', e.target.value)}
                />
              </Field>
              <Field label="Responsable" htmlFor="act-resp" error={errores.responsable} ayuda="Opcional">
                <input
                  id="act-resp"
                  className={input('responsable')}
                  value={form.responsable}
                  maxLength={120}
                  onChange={(e) => set('responsable', e.target.value)}
                  placeholder="Ej.: Psicología"
                />
              </Field>
              <Field label="Lugar" htmlFor="act-lugar" error={errores.lugar} ayuda="Opcional" className="sm:col-span-2">
                <input
                  id="act-lugar"
                  className={input('lugar')}
                  value={form.lugar}
                  maxLength={120}
                  onChange={(e) => set('lugar', e.target.value)}
                  placeholder="Ej.: Auditorio principal"
                />
              </Field>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">2. Población impactada (cobertura)</h3>
              <p className="text-xs text-gray-500">
                Registre una fila por cada programa de formación que participó. Se pueden agregar varias coordinaciones.
              </p>
            </div>
            <EditorCobertura
              filas={form.coberturas}
              onCambio={(c) => set('coberturas', c)}
              catalogos={cat}
              errores={errores}
            />
          </section>
        </form>
      )}
    </Modal>
  )
}
