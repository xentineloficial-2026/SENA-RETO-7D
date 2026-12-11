"""PA-06: gráficos (dimensión, trimestre, ranking) e indicadores se generan sin errores y son coherentes."""

from app.seed import ACTIVIDADES


def test_dashboard_completo_sin_filtros(client):
    r = client.get("/api/estadisticas")
    assert r.status_code == 200
    est = r.json()
    for clave in ("totales", "por_dimension", "por_coordinacion", "por_tipo", "por_trimestre", "ranking", "cumplimiento"):
        assert clave in est
    t = est["totales"]
    assert t["actividades"] == len(ACTIVIDADES)
    assert t["aprendices"] == sum(c[1] for a in ACTIVIDADES for c in a[7])
    assert len(est["por_dimension"]) == 5
    assert sum(d["aprendices"] for d in est["por_dimension"]) == t["aprendices"]
    assert sum(q["actividades"] for q in est["por_trimestre"]) == t["actividades"]
    # Serie temporal continua 2025-Q1 .. 2026-Q4
    assert [q["periodo"] for q in est["por_trimestre"]][0] == "2025-Q1"
    assert [q["periodo"] for q in est["por_trimestre"]][-1] == "2026-Q4"
    assert len(est["por_trimestre"]) == 8


def test_ranking_ordenado(client):
    est = client.get("/api/estadisticas", params={"top": 5}).json()
    valores = [r["aprendices"] for r in est["ranking"]]
    assert len(valores) == 5 and valores == sorted(valores, reverse=True)
    por_fichas = client.get("/api/estadisticas", params={"ranking_por": "fichas"}).json()["ranking"]
    assert [r["fichas"] for r in por_fichas] == sorted((r["fichas"] for r in por_fichas), reverse=True)


def test_dashboard_coincide_con_informe(client):
    est = client.get("/api/estadisticas", params={"anio": 2026, "trimestre": 1}).json()
    inf = client.get("/api/informes/trimestral", params={"anio": 2026, "trimestre": 1}).json()
    assert est["totales"] == inf["totales"]
    assert est["por_dimension"] == inf["por_dimension"]
    assert est["comparativo"]["periodo"] == "2025-Q4"


def test_filtro_por_anio_muestra_cuatro_trimestres(client):
    est = client.get("/api/estadisticas", params={"anio": 2025}).json()
    assert [q["periodo"] for q in est["por_trimestre"]] == ["2025-Q1", "2025-Q2", "2025-Q3", "2025-Q4"]


def test_cumplimiento_de_metas(client):
    est = client.get("/api/estadisticas", params={"anio": 2025, "trimestre": 1}).json()
    c = est["cumplimiento"]
    assert c["disponible"] is True
    salud = next(i for i in c["items"] if i["nombre"] == "Salud")
    assert salud["meta_aprendices"] == 150
    assert salud["aprendices"] == 40 + 25 + 28 + 22 + 25
    assert salud["cumplimiento_aprendices_pct"] == round((40 + 25 + 28 + 22 + 25) * 100 / 150, 1)


def test_metas_editables(client):
    metas = client.get("/api/metas/2025").json()
    assert len(metas) == 20
    nuevas = [
        {k: m[k] for k in ("trimestre", "dimension_id", "meta_actividades", "meta_aprendices")}
        | {"meta_aprendices": 280}
        for m in metas
    ]
    assert client.put("/api/metas/2025", json={"metas": nuevas}).status_code == 200
    est = client.get("/api/estadisticas", params={"anio": 2025, "trimestre": 1}).json()
    salud = next(i for i in est["cumplimiento"]["items"] if i["nombre"] == "Salud")
    assert salud["meta_aprendices"] == 280
    assert salud["cumplimiento_aprendices_pct"] == 50.0


def test_periodos_y_catalogos(client):
    per = client.get("/api/periodos").json()
    assert 2025 in per["anios"] and 2026 in per["anios"]
    cat = client.get("/api/catalogos").json()
    assert len(cat["dimensiones"]) == 5
    assert len(cat["coordinaciones"]) == 5
    assert len(cat["programas"]) == 15
