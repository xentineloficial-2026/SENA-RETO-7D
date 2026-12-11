"""PA-03: al seleccionar un trimestre se consolidan actividades y se calculan estadísticas."""

from app.seed import ACTIVIDADES


def _esperado(anio: int, trimestre: int):
    filas = [a for a in ACTIVIDADES if a[0].startswith(str(anio)) and (int(a[0][5:7]) - 1) // 3 + 1 == trimestre]
    return (
        len(filas),
        sum(c[1] for a in filas for c in a[7]),
        sum(c[2] for a in filas for c in a[7]),
    )


def test_informe_calcula_totales_del_trimestre(client):
    r = client.get("/api/informes/trimestral", params={"anio": 2025, "trimestre": 3})
    assert r.status_code == 200
    inf = r.json()
    act, apr, fic = _esperado(2025, 3)
    assert inf["periodo"]["etiqueta"] == "2025-Q3"
    assert inf["periodo"]["fecha_inicio"] == "2025-07-01" and inf["periodo"]["fecha_fin"] == "2025-09-30"
    assert (inf["totales"]["actividades"], inf["totales"]["aprendices"], inf["totales"]["fichas"]) == (act, apr, fic)
    assert inf["totales"]["promedio_aprendices_actividad"] == round(apr / act, 2)
    assert len(inf["actividades"]) == act
    assert all(a["periodo"] == "2025-Q3" for a in inf["actividades"])
    # Detalle en orden cronológico.
    fechas = [a["fecha"] for a in inf["actividades"]]
    assert fechas == sorted(fechas)


def test_estadisticas_por_dimension_y_coordinacion_cuadran(client):
    inf = client.get("/api/informes/trimestral", params={"anio": 2026, "trimestre": 2}).json()
    t = inf["totales"]
    assert sum(d["actividades"] for d in inf["por_dimension"]) == t["actividades"]
    assert sum(d["aprendices"] for d in inf["por_dimension"]) == t["aprendices"]
    assert sum(c["aprendices"] for c in inf["por_coordinacion"]) == t["aprendices"]
    assert sum(c["fichas"] for c in inf["por_coordinacion"]) == t["fichas"]
    assert sum(p["aprendices"] for p in inf["por_programa"]) == t["aprendices"]
    assert round(sum(d["participacion_pct"] for d in inf["por_dimension"])) == 100
    assert inf["comparativo"]["periodo"] == "2026-Q1"
    assert inf["cumplimiento"]["disponible"] is True


def test_trimestre_sin_actividades(client):
    inf = client.get("/api/informes/trimestral", params={"anio": 2024, "trimestre": 1}).json()
    assert inf["totales"]["actividades"] == 0
    assert inf["totales"]["promedio_aprendices_actividad"] == 0
    assert inf["actividades"] == []


def test_informe_requiere_periodo_valido(client):
    assert client.get("/api/informes/trimestral", params={"anio": 2026}).status_code == 422
    r = client.get("/api/informes/trimestral", params={"anio": 2026, "trimestre": 5})
    assert r.status_code == 422
    assert "trimestre" in r.json()["errors"]


def test_informe_refleja_actividad_nueva(client, actividad_valida):
    antes = client.get("/api/informes/trimestral", params={"anio": 2026, "trimestre": 3}).json()["totales"]
    client.post("/api/actividades", json=actividad_valida)
    despues = client.get("/api/informes/trimestral", params={"anio": 2026, "trimestre": 3}).json()["totales"]
    assert despues["actividades"] == antes["actividades"] + 1
    assert despues["aprendices"] == antes["aprendices"] + 25
