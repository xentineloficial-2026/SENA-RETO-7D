from typing import Annotated

from fastapi import Query

from ..services.consolidacion import Filtros


def filtros_comunes(
    anio: Annotated[int | None, Query(ge=2000, le=2100, description="Año")] = None,
    trimestre: Annotated[int | None, Query(ge=1, le=4, description="Trimestre 1-4")] = None,
    dimension_id: Annotated[int | None, Query(gt=0)] = None,
    coordinacion_id: Annotated[int | None, Query(gt=0)] = None,
    tipo_actividad_id: Annotated[int | None, Query(gt=0)] = None,
    q: Annotated[str | None, Query(max_length=100, description="Texto a buscar")] = None,
) -> Filtros:
    return Filtros(anio, trimestre, dimension_id, coordinacion_id, tipo_actividad_id, (q or "").strip() or None)
