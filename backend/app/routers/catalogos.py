from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import Usuario, requiere, usuario_actual
from ..database import get_db
from ..eventos import difusor
from ..errores import ErrorNegocio
from ..models import Coordinacion, Dimension, ProgramaFormacion, TipoActividad
from ..schemas import CatalogoOut, CatalogosOut, CoordinacionIn, PeriodosOut, ProgramaIn, ProgramaOut
from ..services.consolidacion import anios_disponibles
from ..periodos import trimestre_de

router = APIRouter(prefix="/api", tags=["Catálogos"])


@router.get("/catalogos", response_model=CatalogosOut, summary="Catálogos para formularios y filtros")
def listar_catalogos(db: Session = Depends(get_db), _: Usuario = Depends(usuario_actual)):
    return {
        "dimensiones": db.scalars(select(Dimension).where(Dimension.activo).order_by(Dimension.id)).all(),
        "tipos_actividad": db.scalars(
            select(TipoActividad).where(TipoActividad.activo).order_by(TipoActividad.nombre)
        ).all(),
        "coordinaciones": db.scalars(
            select(Coordinacion).where(Coordinacion.activo).order_by(Coordinacion.nombre)
        ).all(),
        "programas": db.scalars(
            select(ProgramaFormacion).where(ProgramaFormacion.activo).order_by(ProgramaFormacion.nombre)
        ).all(),
    }


@router.post(
    "/catalogos/coordinaciones",
    response_model=CatalogoOut,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar una coordinación",
)
def crear_coordinacion(
    datos: CoordinacionIn, db: Session = Depends(get_db), _: Usuario = Depends(requiere("configuracion.editar"))
):
    if db.scalar(select(Coordinacion.id).where(func.lower(Coordinacion.nombre) == datos.nombre.lower())):
        raise ErrorNegocio("La coordinación ya existe.", {"nombre": "Ya existe una coordinación con este nombre."}, 409)
    coord = Coordinacion(nombre=datos.nombre)
    db.add(coord)
    db.commit()
    difusor.publicar("coordinaciones", "INSERT", coord.id)
    return coord


@router.post(
    "/catalogos/programas",
    response_model=ProgramaOut,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar un programa de formación",
)
def crear_programa(
    datos: ProgramaIn, db: Session = Depends(get_db), _: Usuario = Depends(requiere("configuracion.editar"))
):
    if db.get(Coordinacion, datos.coordinacion_id) is None:
        raise ErrorNegocio("Hay datos inválidos.", {"coordinacion_id": "La coordinación seleccionada no existe."})
    if db.scalar(select(ProgramaFormacion.id).where(func.lower(ProgramaFormacion.nombre) == datos.nombre.lower())):
        raise ErrorNegocio("El programa ya existe.", {"nombre": "Ya existe un programa con este nombre."}, 409)
    prog = ProgramaFormacion(nombre=datos.nombre, nivel=datos.nivel, coordinacion_id=datos.coordinacion_id)
    db.add(prog)
    db.commit()
    difusor.publicar("programas_formacion", "INSERT", prog.id)
    return prog


@router.get("/periodos", response_model=PeriodosOut, summary="Años disponibles y trimestre actual")
def periodos(db: Session = Depends(get_db), _: Usuario = Depends(usuario_actual)):
    from datetime import date

    hoy = date.today()
    return {"anios": anios_disponibles(db), "actual": {"anio": hoy.year, "trimestre": trimestre_de(hoy)}}
