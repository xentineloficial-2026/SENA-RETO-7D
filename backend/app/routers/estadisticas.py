from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..auth import Usuario, requiere
from ..database import get_db
from ..errores import ErrorNegocio
from ..models import Coordinacion, Dimension, TipoActividad
from ..periodos import NOMBRES_TRIMESTRE, etiqueta, rango_trimestre
from ..services import consolidacion as cons
from ..services.actividades import serializar
from .filtros import filtros_comunes

router = APIRouter(prefix="/api", tags=["Indicadores, dashboard e informes"])


@router.get("/estadisticas", summary="KPIs, gráficos, ranking y cumplimiento (HU-04, HU-05)")
def estadisticas(
    f: cons.Filtros = Depends(filtros_comunes),
    ranking_por: Literal["aprendices", "fichas"] = "aprendices",
    top: Annotated[int, Query(ge=1, le=50)] = 10,
    db: Session = Depends(get_db),
    _: Usuario = Depends(requiere("indicadores.ver")),
):
    return cons.resumen(db, f, ranking_por, top)


@router.get("/informes/trimestral", summary="Informe trimestral consolidado (HU-03)")
def informe_trimestral(
    anio: Annotated[int, Query(ge=2000, le=2100)],
    trimestre: Annotated[int, Query(ge=1, le=4)],
    dimension_id: Annotated[int | None, Query(gt=0)] = None,
    coordinacion_id: Annotated[int | None, Query(gt=0)] = None,
    tipo_actividad_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    _: Usuario = Depends(requiere("informes.ver")),
):
    filtros_aplicados: dict[str, str] = {}
    for clave, modelo, valor in (
        ("dimension", Dimension, dimension_id),
        ("coordinacion", Coordinacion, coordinacion_id),
        ("tipo_actividad", TipoActividad, tipo_actividad_id),
    ):
        if valor is not None:
            obj = db.get(modelo, valor)
            if obj is None:
                raise ErrorNegocio("Filtro inválido.", {f"{clave}_id": "El valor seleccionado no existe."})
            filtros_aplicados[clave] = obj.nombre

    f = cons.Filtros(anio, trimestre, dimension_id, coordinacion_id, tipo_actividad_id)
    filas = cons.consultar(db, f)
    filas_cronologicas = sorted(filas, key=lambda x: (x.actividad.fecha, x.actividad.id))
    inicio, fin = rango_trimestre(anio, trimestre)
    return {
        "periodo": {
            "anio": anio,
            "trimestre": trimestre,
            "etiqueta": etiqueta(anio, trimestre),
            "nombre": NOMBRES_TRIMESTRE[trimestre],
            "fecha_inicio": inicio,
            "fecha_fin": fin,
        },
        "filtros_aplicados": filtros_aplicados,
        "generado_en": datetime.now(timezone.utc),
        "totales": cons.totales(filas),
        "comparativo": cons.comparativo(db, f),
        "por_dimension": cons.por_dimension(db, filas, f),
        "por_coordinacion": cons.por_coordinacion(db, filas, f),
        "por_tipo": cons.por_tipo(db, filas),
        "por_programa": cons.por_programa(filas),
        "ranking": cons.ranking(filas, "aprendices", 5),
        "cumplimiento": cons.cumplimiento(db, filas, f),
        "actividades": [serializar(x.actividad, coordinacion_id) for x in filas_cronologicas],
    }
