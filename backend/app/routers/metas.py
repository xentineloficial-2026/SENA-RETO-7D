from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import Usuario, requiere
from ..database import get_db
from ..eventos import difusor
from ..errores import ErrorNegocio
from ..models import Dimension, Meta
from ..schemas import MetaOut, MetasIn

router = APIRouter(prefix="/api/metas", tags=["Metas"])

Anio = Annotated[int, Path(ge=2000, le=2100)]


def _metas_anio(db: Session, anio: int) -> list[dict]:
    dims = db.scalars(select(Dimension).where(Dimension.activo).order_by(Dimension.id)).all()
    existentes = {(m.trimestre, m.dimension_id): m for m in db.scalars(select(Meta).where(Meta.anio == anio))}
    salida = []
    for d in dims:
        for t in (1, 2, 3, 4):
            m = existentes.get((t, d.id))
            salida.append(
                {
                    "anio": anio,
                    "trimestre": t,
                    "dimension_id": d.id,
                    "dimension": d.nombre,
                    "meta_actividades": m.meta_actividades if m else 0,
                    "meta_aprendices": m.meta_aprendices if m else 0,
                }
            )
    return salida


@router.get("/{anio}", response_model=list[MetaOut], summary="Metas trimestrales por dimensión de un año")
def listar_metas(anio: Anio, db: Session = Depends(get_db), _: Usuario = Depends(requiere("indicadores.ver"))):
    return _metas_anio(db, anio)


@router.put("/{anio}", response_model=list[MetaOut], summary="Guardar metas de un año")
def guardar_metas(
    anio: Anio, datos: MetasIn, db: Session = Depends(get_db), _: Usuario = Depends(requiere("configuracion.editar"))
):
    dims = {d.id for d in db.scalars(select(Dimension))}
    for i, m in enumerate(datos.metas):
        if m.dimension_id not in dims:
            raise ErrorNegocio("Hay datos inválidos.", {f"metas.{i}.dimension_id": "La dimensión no existe."})
    existentes = {(m.trimestre, m.dimension_id): m for m in db.scalars(select(Meta).where(Meta.anio == anio))}
    for m in datos.metas:
        actual = existentes.get((m.trimestre, m.dimension_id))
        if actual is None:
            db.add(Meta(anio=anio, **m.model_dump()))
        else:
            actual.meta_actividades = m.meta_actividades
            actual.meta_aprendices = m.meta_aprendices
    db.commit()
    difusor.publicar("metas", "UPDATE", anio)
    return _metas_anio(db, anio)
