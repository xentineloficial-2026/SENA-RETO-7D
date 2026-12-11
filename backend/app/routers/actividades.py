from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from ..auth import Usuario, requiere
from ..database import get_db
from ..schemas import ActividadesPagina, ActividadIn, ActividadOut, CoberturasIn
from ..services import actividades as svc
from ..services.consolidacion import Filtros, consultar
from .filtros import filtros_comunes

router = APIRouter(prefix="/api/actividades", tags=["Actividades y cobertura"])

CamposOrden = Literal["fecha", "nombre", "dimension", "tipo_actividad", "aprendices", "fichas"]


@router.get("", response_model=ActividadesPagina, summary="Listado histórico con buscador y filtros")
def listar(
    f: Filtros = Depends(filtros_comunes),
    orden: CamposOrden = "fecha",
    direccion: Literal["asc", "desc"] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 10,
    db: Session = Depends(get_db),
    _: Usuario = Depends(requiere("actividades.ver")),
):
    filas = consultar(db, f)
    claves = {
        "fecha": lambda x: (x.actividad.fecha, x.actividad.id),
        "nombre": lambda x: x.actividad.nombre.lower(),
        "dimension": lambda x: (x.actividad.dimension.nombre, x.actividad.fecha),
        "tipo_actividad": lambda x: (x.actividad.tipo_actividad.nombre, x.actividad.fecha),
        "aprendices": lambda x: (x.aprendices, x.actividad.fecha),
        "fichas": lambda x: (x.fichas, x.actividad.fecha),
    }
    filas.sort(key=claves[orden], reverse=direccion == "desc")
    inicio = (page - 1) * page_size
    return {
        "items": [svc.serializar(x.actividad, f.coordinacion_id) for x in filas[inicio : inicio + page_size]],
        "total": len(filas),
        "page": page,
        "page_size": page_size,
        "totales": {
            "actividades": len(filas),
            "aprendices": sum(x.aprendices for x in filas),
            "fichas": sum(x.fichas for x in filas),
        },
    }


@router.get("/{actividad_id}", response_model=ActividadOut, summary="Detalle de una actividad")
def detalle(actividad_id: int, db: Session = Depends(get_db), _: Usuario = Depends(requiere("actividades.ver"))):
    return svc.serializar(svc.obtener(db, actividad_id))


@router.post("", response_model=ActividadOut, status_code=status.HTTP_201_CREATED, summary="Registrar actividad (HU-01)")
def crear(datos: ActividadIn, db: Session = Depends(get_db), usuario: Usuario = Depends(requiere("actividades.crear"))):
    return svc.serializar(svc.crear(db, datos, usuario))


@router.put("/{actividad_id}", response_model=ActividadOut, summary="Actualizar actividad")
def actualizar(
    actividad_id: int,
    datos: ActividadIn,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requiere("actividades.crear")),
):
    return svc.serializar(svc.actualizar(db, actividad_id, datos, usuario))


@router.put(
    "/{actividad_id}/coberturas",
    response_model=ActividadOut,
    summary="Registrar / actualizar la población impactada (HU-02)",
)
def registrar_cobertura(
    actividad_id: int,
    datos: CoberturasIn,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requiere("actividades.crear")),
):
    return svc.serializar(svc.reemplazar_coberturas(db, actividad_id, datos.coberturas, usuario))


@router.delete("/{actividad_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Eliminar actividad")
def eliminar(actividad_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(requiere("actividades.crear"))):
    svc.eliminar(db, actividad_id, usuario)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
