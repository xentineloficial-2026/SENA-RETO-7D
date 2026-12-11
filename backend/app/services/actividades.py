"""Reglas de negocio de registro de actividades (HU-01) y cobertura (HU-02)."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import SinPermiso, Usuario
from ..errores import ErrorNegocio, NoEncontrado
from ..eventos import difusor
from ..models import Actividad, Cobertura, Coordinacion, Dimension, ProgramaFormacion, TipoActividad
from ..periodos import etiqueta, trimestre_de
from ..schemas import ActividadIn, CoberturaIn


def serializar(a: Actividad, coordinacion_id: int | None = None) -> dict:
    """Convierte una actividad a dict de salida.

    Si se indica `coordinacion_id`, solo se incluyen (y suman) las coberturas de esa coordinación,
    igual que en los informes e indicadores.
    """
    coberturas = [c for c in a.coberturas if coordinacion_id is None or c.coordinacion_id == coordinacion_id]
    return {
        "id": a.id,
        "nombre": a.nombre,
        "objetivo": a.objetivo,
        "dimension_id": a.dimension_id,
        "dimension": a.dimension.nombre,
        "tipo_actividad_id": a.tipo_actividad_id,
        "tipo_actividad": a.tipo_actividad.nombre,
        "fecha": a.fecha,
        "anio": a.anio,
        "trimestre": a.trimestre,
        "periodo": etiqueta(a.anio, a.trimestre),
        "responsable": a.responsable,
        "lugar": a.lugar,
        "creado_por": a.creado_por,
        "creado_por_nombre": a.autor.nombre if a.autor else None,
        "coberturas": [
            {
                "id": c.id,
                "coordinacion_id": c.coordinacion_id,
                "coordinacion": c.coordinacion.nombre,
                "programa_id": c.programa_id,
                "programa": c.programa.nombre,
                "nivel": c.programa.nivel,
                "aprendices": c.aprendices,
                "fichas": c.fichas,
            }
            for c in coberturas
        ],
        "total_aprendices": sum(c.aprendices for c in coberturas),
        "total_fichas": sum(c.fichas for c in coberturas),
        "creado_en": a.creado_en,
        "actualizado_en": a.actualizado_en,
    }


def obtener(db: Session, actividad_id: int) -> Actividad:
    act = db.get(Actividad, actividad_id)
    if act is None:
        raise NoEncontrado(f"No existe la actividad con id {actividad_id}.")
    return act


def verificar_edicion(act: Actividad, usuario: Usuario) -> None:
    """El coordinador modifica cualquier actividad; el profesional, solo las que registró."""
    if usuario.puede("actividades.editar_todas"):
        return
    if usuario.puede("actividades.editar_propias") and act.creado_por is not None and act.creado_por == usuario.id:
        return
    raise SinPermiso(
        "Solo puede modificar las actividades que usted registró. Solicite el cambio al coordinador de Bienestar."
    )


def _validar_catalogos(db: Session, datos: ActividadIn) -> None:
    errores: dict[str, str] = {}
    dim = db.get(Dimension, datos.dimension_id)
    if dim is None or not dim.activo:
        errores["dimension_id"] = "La dimensión seleccionada no existe."
    tipo = db.get(TipoActividad, datos.tipo_actividad_id)
    if tipo is None or not tipo.activo:
        errores["tipo_actividad_id"] = "El tipo de actividad seleccionado no existe."
    if errores:
        raise ErrorNegocio("Hay datos inválidos. Revise los campos marcados.", errores)


def _validar_coberturas(db: Session, coberturas: list[CoberturaIn]) -> None:
    errores: dict[str, str] = {}
    vistos: set[int] = set()
    for i, c in enumerate(coberturas):
        coord = db.get(Coordinacion, c.coordinacion_id)
        if coord is None:
            errores[f"coberturas.{i}.coordinacion_id"] = "La coordinación seleccionada no existe."
            continue
        prog = db.get(ProgramaFormacion, c.programa_id)
        if prog is None:
            errores[f"coberturas.{i}.programa_id"] = "El programa seleccionado no existe."
            continue
        if prog.coordinacion_id != c.coordinacion_id:
            errores[f"coberturas.{i}.programa_id"] = "El programa no pertenece a la coordinación seleccionada."
        if c.programa_id in vistos:
            errores[f"coberturas.{i}.programa_id"] = "El programa ya fue registrado en esta actividad."
        vistos.add(c.programa_id)
    if errores:
        raise ErrorNegocio("Hay datos inválidos en la población impactada.", errores)


def _validar_duplicado(db: Session, datos: ActividadIn, excluir_id: int | None = None) -> None:
    stmt = select(Actividad.id).where(
        func.lower(Actividad.nombre) == datos.nombre.lower(),
        Actividad.fecha == datos.fecha,
    )
    if excluir_id is not None:
        stmt = stmt.where(Actividad.id != excluir_id)
    if db.scalar(stmt) is not None:
        raise ErrorNegocio(
            "Ya existe una actividad con el mismo nombre en esa fecha.",
            {"nombre": "Ya existe una actividad con este nombre en la misma fecha."},
            status_code=409,
        )


def _aplicar_coberturas(db: Session, act: Actividad, coberturas: list[CoberturaIn]) -> None:
    if act.coberturas:
        # Se eliminan primero las filas previas para no chocar con la restricción única
        # (actividad, programa) al volver a registrar el mismo programa.
        act.coberturas.clear()
        db.flush()
    for c in coberturas:
        act.coberturas.append(Cobertura(**c.model_dump()))


def crear(db: Session, datos: ActividadIn, usuario: Usuario) -> Actividad:
    _validar_catalogos(db, datos)
    _validar_coberturas(db, datos.coberturas)
    _validar_duplicado(db, datos)
    act = Actividad(
        nombre=datos.nombre,
        objetivo=datos.objetivo,
        dimension_id=datos.dimension_id,
        tipo_actividad_id=datos.tipo_actividad_id,
        fecha=datos.fecha,
        anio=datos.fecha.year,
        trimestre=trimestre_de(datos.fecha),
        responsable=datos.responsable,
        lugar=datos.lugar,
        creado_por=usuario.id,
    )
    _aplicar_coberturas(db, act, datos.coberturas)
    db.add(act)
    db.commit()
    db.refresh(act)
    difusor.publicar("actividades", "INSERT", act.id)
    return act


def actualizar(db: Session, actividad_id: int, datos: ActividadIn, usuario: Usuario) -> Actividad:
    act = obtener(db, actividad_id)
    verificar_edicion(act, usuario)
    _validar_catalogos(db, datos)
    _validar_coberturas(db, datos.coberturas)
    _validar_duplicado(db, datos, excluir_id=actividad_id)
    act.nombre = datos.nombre
    act.objetivo = datos.objetivo
    act.dimension_id = datos.dimension_id
    act.tipo_actividad_id = datos.tipo_actividad_id
    act.fecha = datos.fecha
    act.anio = datos.fecha.year
    act.trimestre = trimestre_de(datos.fecha)
    act.responsable = datos.responsable
    act.lugar = datos.lugar
    _aplicar_coberturas(db, act, datos.coberturas)
    db.flush()
    db.commit()
    db.expire(act)
    difusor.publicar("actividades", "UPDATE", actividad_id)
    return obtener(db, actividad_id)


def reemplazar_coberturas(db: Session, actividad_id: int, coberturas: list[CoberturaIn], usuario: Usuario) -> Actividad:
    act = obtener(db, actividad_id)
    verificar_edicion(act, usuario)
    _validar_coberturas(db, coberturas)
    _aplicar_coberturas(db, act, coberturas)
    db.flush()
    db.commit()
    db.expire(act)
    difusor.publicar("coberturas", "UPDATE", actividad_id)
    return obtener(db, actividad_id)


def eliminar(db: Session, actividad_id: int, usuario: Usuario) -> None:
    act = obtener(db, actividad_id)
    verificar_edicion(act, usuario)
    db.delete(act)
    db.commit()
    difusor.publicar("actividades", "DELETE", actividad_id)
