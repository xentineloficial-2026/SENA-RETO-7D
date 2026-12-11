import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../../api/client'
import { useCatalogos, useGuardarCobertura } from '../../api/hooks'
import type { Actividad } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Cargando } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { fmtFecha } from '../../lib/format'
import { EditorCobertura } from './EditorCobertura'
import { aCoberturasIn, nuevaFila, validarCoberturas, type Errores, type FilaCobertura } from './validacion'

interface Props {
  actividad: Actividad | null
  onCerrar: () => void
}

/** HU-02 como paso complementario: registrar/actualizar la cobertura de una actividad existente. */
export function ModalCobertura({ actividad, onCerrar }: Props) {
  const { data: cat } = useCatalogos()
  const guardar = useGuardarCobertura()
  const [filas, setFilas] = useState<FilaCobertura[]>([])
  const [errores, setErrores] = useState<Errores>({})

  useEffect(() => {
    if (!actividad) return
    setErrores({})
    setFilas(
      actividad.coberturas.length
        ? actividad.coberturas.map((c) =>
            nuevaFila({
              coordinacion_id: String(c.coordinacion_id),
              programa_id: String(c.programa_id),
              aprendices: String(c.aprendices),
              fichas: String(c.fichas),
            }),
          )
        : [nuevaFila()],
    )
  }, [actividad])

  async function enviar() {
    if (!actividad) return
    const errs = validarCoberturas(filas)
    setErrores(errs)
    if (Object.keys(errs).length) {
      toast.error('Revise los datos de cobertura.')
      return
    }
    try {
      const r = await guardar.mutateAsync({ id: actividad.id, coberturas: aCoberturasIn(filas) })
      toast.success('Cobertura guardada. Los totales se actualizaron.', {
        description: `${r.total_aprendices} aprendices · ${r.total_fichas} fichas`,
      })
      onCerrar()
    } catch (err) {
      if (err instanceof ApiError) setErrores(err.errors)
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la cobertura.')
    }
  }

  return (
    <Modal
      abierto={actividad !== null}
      onCerrar={onCerrar}
      ancho="lg"
      titulo="Registrar población impactada"
      subtitulo={actividad ? `${actividad.nombre} · ${fmtFecha(actividad.fecha)}` : undefined}
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" onClick={enviar} cargando={guardar.isPending}>
            Guardar cobertura
          </Button>
        </>
      }
    >
      {!cat ? (
        <Cargando />
      ) : (
        <EditorCobertura filas={filas} onCambio={setFilas} catalogos={cat} errores={errores} prefijoId="mcob" />
      )}
    </Modal>
  )
}
