"""Motor único de consolidación.

Dashboard (HU-05), indicadores (HU-04) e informe trimestral (HU-03) usan estas mismas
funciones, por lo que las cifras en pantalla y en los archivos exportados coinciden siempre.

Reglas de consolidación:
* Aprendices y fichas se suman por actividad (son participaciones, no personas únicas).
* Con filtro de coordinación, una actividad cuenta si tiene cobertura en esa coordinación y solo se
  suman las filas de cobertura de esa coordinación.
* Promedio de aprendices por actividad = total aprendices / total actividades.
* Promedio de aprendices por ficha     = total aprendices / total fichas.
* Participación (%)                     = aprendices del grupo / total aprendices del periodo × 100.
* Cumplimiento de meta (%)              = logrado / meta × 100 (metas trimestrales por dimensión).
"""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date

from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from ..models import Actividad, Cobertura, Coordinacion, Dimension, Meta, ProgramaFormacion, TipoActividad
from ..periodos import etiqueta, trimestre_anterior


@dataclass(frozen=True)
class Filtros:
    anio: int | None = None
    trimestre: int | None = None
    dimension_id: int | None = None
    coordinacion_id: int | None = None
    tipo_actividad_id: int | None = None
    q: str | None = None



@dataclass
class Fila:
    """Actividad con las coberturas que caen dentro del alcance de los filtros."""

    actividad: Actividad
    coberturas: list[Cobertura]

    @property
    def aprendices(self) -> int:
        return sum(c.aprendices for c in self.coberturas)

    @property
    def fichas(self) -> int:
        return sum(c.fichas for c in self.coberturas)


def _div(a: float, b: float) -> float:
    return round(a / b, 2) if b else 0.0


def _pct(a: float, b: float) -> float:
    return round(a * 100 / b, 1) if b else 0.0


# --------------------------------------------------------------------------- #
# Consulta
# --------------------------------------------------------------------------- #
def consultar(db: Session, f: Filtros) -> list[Fila]:
    stmt = select(Actividad)
    if f.anio is not None:
        stmt = stmt.where(Actividad.anio == f.anio)
    if f.trimestre is not None:
        stmt = stmt.where(Actividad.trimestre == f.trimestre)
    if f.dimension_id is not None:
        stmt = stmt.where(Actividad.dimension_id == f.dimension_id)
    if f.tipo_actividad_id is not None:
        stmt = stmt.where(Actividad.tipo_actividad_id == f.tipo_actividad_id)
    if f.coordinacion_id is not None:
        stmt = stmt.where(
            exists().where(Cobertura.actividad_id == Actividad.id, Cobertura.coordinacion_id == f.coordinacion_id)
        )
    if f.q:
        patron = f"%{f.q.strip().lower()}%"
        en_programa = exists().where(
            Cobertura.actividad_id == Actividad.id,
            Cobertura.programa_id == ProgramaFormacion.id,
            func.lower(ProgramaFormacion.nombre).like(patron),
        )
        stmt = stmt.where(
            or_(
                func.lower(Actividad.nombre).like(patron),
                func.lower(Actividad.objetivo).like(patron),
                func.lower(func.coalesce(Actividad.responsable, "")).like(patron),
                func.lower(func.coalesce(Actividad.lugar, "")).like(patron),
                en_programa,
            )
        )
    stmt = stmt.order_by(Actividad.fecha.desc(), Actividad.id.desc())
    actividades = db.scalars(stmt).unique().all()
    return [
        Fila(a, [c for c in a.coberturas if f.coordinacion_id is None or c.coordinacion_id == f.coordinacion_id])
        for a in actividades
    ]


# --------------------------------------------------------------------------- #
# Cálculos
# --------------------------------------------------------------------------- #
def totales(filas: list[Fila]) -> dict:
    act = len(filas)
    apr = sum(x.aprendices for x in filas)
    fic = sum(x.fichas for x in filas)
    programas = {c.programa_id for x in filas for c in x.coberturas}
    coordinaciones = {c.coordinacion_id for x in filas for c in x.coberturas}
    return {
        "actividades": act,
        "aprendices": apr,
        "fichas": fic,
        "promedio_aprendices_actividad": _div(apr, act),
        "promedio_aprendices_ficha": _div(apr, fic),
        "promedio_fichas_actividad": _div(fic, act),
        "actividades_sin_cobertura": sum(1 for x in filas if not x.coberturas),
        "programas_impactados": len(programas),
        "coordinaciones_impactadas": len(coordinaciones),
        "dimensiones_atendidas": len({x.actividad.dimension_id for x in filas}),
    }


def _grupo(nombre: str, id_: int, act: int, apr: int, fic: int, total_apr: int) -> dict:
    return {
        "id": id_,
        "nombre": nombre,
        "actividades": act,
        "aprendices": apr,
        "fichas": fic,
        "promedio_aprendices_actividad": _div(apr, act),
        "promedio_aprendices_ficha": _div(apr, fic),
        "participacion_pct": _pct(apr, total_apr),
    }


def por_dimension(db: Session, filas: list[Fila], f: Filtros) -> list[dict]:
    dims = db.scalars(select(Dimension).order_by(Dimension.id)).all()
    if f.dimension_id is not None:
        dims = [d for d in dims if d.id == f.dimension_id]
    total_apr = sum(x.aprendices for x in filas)
    acc: dict[int, list[int]] = defaultdict(lambda: [0, 0, 0])
    for x in filas:
        g = acc[x.actividad.dimension_id]
        g[0] += 1
        g[1] += x.aprendices
        g[2] += x.fichas
    return [_grupo(d.nombre, d.id, *acc[d.id], total_apr) for d in dims if d.activo or d.id in acc]


def por_coordinacion(db: Session, filas: list[Fila], f: Filtros) -> list[dict]:
    coords = db.scalars(select(Coordinacion).order_by(Coordinacion.nombre)).all()
    if f.coordinacion_id is not None:
        coords = [c for c in coords if c.id == f.coordinacion_id]
    total_apr = sum(x.aprendices for x in filas)
    acts: dict[int, set[int]] = defaultdict(set)
    apr: dict[int, int] = defaultdict(int)
    fic: dict[int, int] = defaultdict(int)
    for x in filas:
        for c in x.coberturas:
            acts[c.coordinacion_id].add(x.actividad.id)
            apr[c.coordinacion_id] += c.aprendices
            fic[c.coordinacion_id] += c.fichas
    return [
        _grupo(c.nombre, c.id, len(acts[c.id]), apr[c.id], fic[c.id], total_apr)
        for c in coords
        if c.activo or c.id in acts
    ]


def por_tipo(db: Session, filas: list[Fila]) -> list[dict]:
    tipos = db.scalars(select(TipoActividad).order_by(TipoActividad.nombre)).all()
    total_apr = sum(x.aprendices for x in filas)
    acc: dict[int, list[int]] = defaultdict(lambda: [0, 0, 0])
    for x in filas:
        g = acc[x.actividad.tipo_actividad_id]
        g[0] += 1
        g[1] += x.aprendices
        g[2] += x.fichas
    return [_grupo(t.nombre, t.id, *acc[t.id], total_apr) for t in tipos if t.activo or t.id in acc]


def por_programa(filas: list[Fila]) -> list[dict]:
    total_apr = sum(x.aprendices for x in filas)
    info: dict[int, dict] = {}
    acts: dict[int, set[int]] = defaultdict(set)
    for x in filas:
        for c in x.coberturas:
            g = info.setdefault(
                c.programa_id,
                {
                    "id": c.programa_id,
                    "nombre": c.programa.nombre,
                    "nivel": c.programa.nivel,
                    "coordinacion": c.coordinacion.nombre,
                    "aprendices": 0,
                    "fichas": 0,
                },
            )
            g["aprendices"] += c.aprendices
            g["fichas"] += c.fichas
            acts[c.programa_id].add(x.actividad.id)
    salida = []
    for pid, g in info.items():
        g["actividades"] = len(acts[pid])
        g["participacion_pct"] = _pct(g["aprendices"], total_apr)
        salida.append(g)
    return sorted(salida, key=lambda g: (-g["aprendices"], g["nombre"]))


def _periodos_serie(filas: list[Fila], f: Filtros) -> list[tuple[int, int]]:
    """Trimestres del eje temporal, incluyendo trimestres sin actividad (valor 0)."""
    presentes = sorted({(x.actividad.anio, x.actividad.trimestre) for x in filas})
    if f.anio is not None and f.trimestre is not None:
        return [(f.anio, f.trimestre)]
    if f.anio is not None:
        return [(f.anio, t) for t in (1, 2, 3, 4)]
    if not presentes:
        return []
    if f.trimestre is not None:
        anios = range(presentes[0][0], presentes[-1][0] + 1)
        return [(a, f.trimestre) for a in anios]
    (a0, t0), (a1, t1) = presentes[0], presentes[-1]
    serie, a, t = [], a0, t0
    while (a, t) <= (a1, t1):
        serie.append((a, t))
        a, t = (a, t + 1) if t < 4 else (a + 1, 1)
    return serie


def por_trimestre(filas: list[Fila], f: Filtros) -> list[dict]:
    acc: dict[tuple[int, int], list[int]] = defaultdict(lambda: [0, 0, 0])
    for x in filas:
        g = acc[(x.actividad.anio, x.actividad.trimestre)]
        g[0] += 1
        g[1] += x.aprendices
        g[2] += x.fichas
    salida = []
    for anio, trim in _periodos_serie(filas, f):
        act, apr, fic = acc[(anio, trim)]
        salida.append(
            {
                "anio": anio,
                "trimestre": trim,
                "periodo": etiqueta(anio, trim),
                "actividades": act,
                "aprendices": apr,
                "fichas": fic,
                "promedio_aprendices_actividad": _div(apr, act),
                "promedio_aprendices_ficha": _div(apr, fic),
            }
        )
    return salida


def ranking(filas: list[Fila], criterio: str = "aprendices", top: int = 10) -> list[dict]:
    clave = (lambda x: (x.fichas, x.aprendices)) if criterio == "fichas" else (lambda x: (x.aprendices, x.fichas))
    ordenadas = sorted(filas, key=lambda x: (*(-v for v in clave(x)), x.actividad.nombre))
    return [
        {
            "posicion": i,
            "id": x.actividad.id,
            "nombre": x.actividad.nombre,
            "dimension": x.actividad.dimension.nombre,
            "tipo_actividad": x.actividad.tipo_actividad.nombre,
            "fecha": x.actividad.fecha,
            "periodo": etiqueta(x.actividad.anio, x.actividad.trimestre),
            "aprendices": x.aprendices,
            "fichas": x.fichas,
        }
        for i, x in enumerate(ordenadas[:top], start=1)
    ]


def cumplimiento(db: Session, filas: list[Fila], f: Filtros) -> dict:
    """Cumplimiento de metas por dimensión (las metas son institucionales, no por coordinación)."""
    if f.coordinacion_id is not None:
        return {
            "disponible": False,
            "motivo": "Las metas se definen por dimensión para toda la institución; "
            "quite el filtro de coordinación para ver el cumplimiento.",
            "items": [],
            "total": None,
        }
    stmt = select(Meta)
    if f.anio is not None:
        stmt = stmt.where(Meta.anio == f.anio)
    if f.trimestre is not None:
        stmt = stmt.where(Meta.trimestre == f.trimestre)
    if f.dimension_id is not None:
        stmt = stmt.where(Meta.dimension_id == f.dimension_id)
    metas = db.scalars(stmt).all()
    if not metas:
        return {
            "disponible": False,
            "motivo": "No hay metas registradas para el periodo seleccionado.",
            "items": [],
            "total": None,
        }
    periodos_meta = {(m.anio, m.trimestre) for m in metas}
    meta_act: dict[int, int] = defaultdict(int)
    meta_apr: dict[int, int] = defaultdict(int)
    for m in metas:
        meta_act[m.dimension_id] += m.meta_actividades
        meta_apr[m.dimension_id] += m.meta_aprendices
    log_act: dict[int, int] = defaultdict(int)
    log_apr: dict[int, int] = defaultdict(int)
    for x in filas:
        # Solo se compara contra periodos que tienen meta definida.
        if (x.actividad.anio, x.actividad.trimestre) in periodos_meta:
            log_act[x.actividad.dimension_id] += 1
            log_apr[x.actividad.dimension_id] += x.aprendices
    dims = db.scalars(select(Dimension).order_by(Dimension.id)).all()
    items = []
    for d in dims:
        if d.id not in meta_act and d.id not in log_act:
            continue
        items.append(
            {
                "id": d.id,
                "nombre": d.nombre,
                "meta_actividades": meta_act[d.id],
                "actividades": log_act[d.id],
                "cumplimiento_actividades_pct": _pct(log_act[d.id], meta_act[d.id]) if meta_act[d.id] else None,
                "meta_aprendices": meta_apr[d.id],
                "aprendices": log_apr[d.id],
                "cumplimiento_aprendices_pct": _pct(log_apr[d.id], meta_apr[d.id]) if meta_apr[d.id] else None,
            }
        )
    t_meta_act, t_meta_apr = sum(meta_act.values()), sum(meta_apr.values())
    t_act, t_apr = sum(log_act.values()), sum(log_apr.values())
    return {
        "disponible": True,
        "motivo": None,
        "items": items,
        "total": {
            "meta_actividades": t_meta_act,
            "actividades": t_act,
            "cumplimiento_actividades_pct": _pct(t_act, t_meta_act) if t_meta_act else None,
            "meta_aprendices": t_meta_apr,
            "aprendices": t_apr,
            "cumplimiento_aprendices_pct": _pct(t_apr, t_meta_apr) if t_meta_apr else None,
        },
    }


def comparativo(db: Session, f: Filtros) -> dict | None:
    """Totales del trimestre anterior (solo cuando se selecciona un año y un trimestre)."""
    if f.anio is None or f.trimestre is None:
        return None
    anio, trim = trimestre_anterior(f.anio, f.trimestre)
    previo = Filtros(anio, trim, f.dimension_id, f.coordinacion_id, f.tipo_actividad_id, f.q)
    t = totales(consultar(db, previo))
    return {
        "periodo": etiqueta(anio, trim),
        "actividades": t["actividades"],
        "aprendices": t["aprendices"],
        "fichas": t["fichas"],
    }


def resumen(db: Session, f: Filtros, criterio_ranking: str = "aprendices", top: int = 10) -> dict:
    filas = consultar(db, f)
    return {
        "totales": totales(filas),
        "comparativo": comparativo(db, f),
        "por_dimension": por_dimension(db, filas, f),
        "por_coordinacion": por_coordinacion(db, filas, f),
        "por_tipo": por_tipo(db, filas),
        "por_trimestre": por_trimestre(filas, f),
        "ranking": ranking(filas, criterio_ranking, top),
        "cumplimiento": cumplimiento(db, filas, f),
    }


def anios_disponibles(db: Session) -> list[int]:
    anios = set(db.scalars(select(Actividad.anio).distinct()).all())
    anios |= set(db.scalars(select(Meta.anio).distinct()).all())
    anios.add(date.today().year)
    return sorted(anios, reverse=True)
