import { useState } from 'react'
import { toast } from 'sonner'
import { useEliminarActividad } from '../../api/hooks'
import type { Actividad } from '../../api/types'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { useAuth } from '../../hooks/useAuth'
import { fmtFecha } from '../../lib/format'
import { puedeModificarActividad } from '../../lib/permisos'
import { DetalleActividad } from './DetalleActividad'
import { FormularioActividad } from './FormularioActividad'
import { ModalCobertura } from './ModalCobertura'

/** Centraliza los diálogos de una actividad (ver, registrar, editar, cobertura, eliminar). */
export function useGestorActividades({ soloLectura = false }: { soloLectura?: boolean } = {}) {
  const [detalleId, setDetalleId] = useState<number | null>(null)
  const [form, setForm] = useState<{ abierto: boolean; actividad: Actividad | null }>({ abierto: false, actividad: null })
  const [cobertura, setCobertura] = useState<Actividad | null>(null)
  const [aEliminar, setAEliminar] = useState<Actividad | null>(null)
  const eliminar = useEliminarActividad()
  const { usuario, puede } = useAuth()
  const puedeModificar = (a: Pick<Actividad, 'creado_por'>) => !soloLectura && puedeModificarActividad(usuario, a)

  const editar = (a: Actividad) => {
    setDetalleId(null)
    setForm({ abierto: true, actividad: a })
  }
  const registrarCobertura = (a: Actividad) => {
    setDetalleId(null)
    setCobertura(a)
  }
  const pedirEliminar = (a: Actividad) => {
    setDetalleId(null)
    setAEliminar(a)
  }

  async function confirmarEliminar() {
    if (!aEliminar) return
    try {
      await eliminar.mutateAsync(aEliminar.id)
      toast.success('Actividad eliminada.', { description: aEliminar.nombre })
      setAEliminar(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo eliminar la actividad.')
    }
  }

  const modales = (
    <>
      <DetalleActividad
        id={detalleId}
        onCerrar={() => setDetalleId(null)}
        onEditar={soloLectura ? undefined : editar}
        onCobertura={soloLectura ? undefined : registrarCobertura}
        onEliminar={soloLectura ? undefined : pedirEliminar}
        puedeModificar={puedeModificar}
      />
      <FormularioActividad
        abierto={form.abierto}
        actividad={form.actividad}
        onCerrar={() => setForm({ abierto: false, actividad: null })}
      />
      <ModalCobertura actividad={cobertura} onCerrar={() => setCobertura(null)} />
      <ConfirmDialog
        abierto={aEliminar !== null}
        titulo="Eliminar actividad"
        mensaje={
          aEliminar && (
            <>
              ¿Desea eliminar <strong>{aEliminar.nombre}</strong> ({fmtFecha(aEliminar.fecha)})? También se eliminará su
              población impactada y los totales se recalcularán. Esta acción no se puede deshacer.
            </>
          )
        }
        cargando={eliminar.isPending}
        onConfirmar={confirmarEliminar}
        onCancelar={() => setAEliminar(null)}
      />
    </>
  )

  return {
    /** Puede registrar actividades nuevas (profesional y coordinador). */
    puedeRegistrar: !soloLectura && puede('actividades.crear'),
    puedeModificar,
    verDetalle: setDetalleId,
    nueva: () => setForm({ abierto: true, actividad: null }),
    editar,
    registrarCobertura,
    pedirEliminar,
    modales,
  }
}
