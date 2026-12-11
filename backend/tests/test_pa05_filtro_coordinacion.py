"""PA-05: con filtro de coordinación, tablas, KPIs y gráficos muestran solo esa información."""

from app.seed import ACTIVIDADES, COORDINACIONES

COORD = "Coordinación Académica de Industria"
PROGRAMAS_COORD = {codigo for codigo, _, _ in COORDINACIONES[COORD]}


def _coord_id(client):
    return next(c["id"] for c in client.get("/api/catalogos").json()["coordinaciones"] if c["nombre"] == COORD)


def test_kpis_y_graficos_filtrados(client):
    cid = _coord_id(client)
    est = client.get("/api/estadisticas", params={"coordinacion_id": cid}).json()
    filas = [a for a in ACTIVIDADES if any(c[0] in PROGRAMAS_COORD for c in a[7])]
    apr = sum(c[1] for a in filas for c in a[7] if c[0] in PROGRAMAS_COORD)
    fic = sum(c[2] for a in filas for c in a[7] if c[0] in PROGRAMAS_COORD)
    assert est["totales"]["actividades"] == len(filas)
    assert est["totales"]["aprendices"] == apr
    assert est["totales"]["fichas"] == fic
    assert [c["nombre"] for c in est["por_coordinacion"]] == [COORD]
    assert sum(d["aprendices"] for d in est["por_dimension"]) == apr
    assert sum(t["aprendices"] for t in est["por_trimestre"]) == apr
    assert all(r["aprendices"] <= apr for r in est["ranking"])
    assert est["cumplimiento"]["disponible"] is False


def test_listado_historico_filtrado(client):
    cid = _coord_id(client)
    r = client.get("/api/actividades", params={"coordinacion_id": cid, "page_size": 200}).json()
    assert r["total"] > 0
    for act in r["items"]:
        assert act["coberturas"], "cada actividad debe tener cobertura en la coordinación"
        assert {c["coordinacion"] for c in act["coberturas"]} == {COORD}
    assert r["totales"]["aprendices"] == sum(a["total_aprendices"] for a in r["items"])


def test_informe_filtrado_por_coordinacion(client):
    cid = _coord_id(client)
    inf = client.get("/api/informes/trimestral", params={"anio": 2025, "trimestre": 4, "coordinacion_id": cid}).json()
    assert inf["filtros_aplicados"] == {"coordinacion": COORD}
    for act in inf["actividades"]:
        assert {c["coordinacion"] for c in act["coberturas"]} == {COORD}
    assert sum(a["total_aprendices"] for a in inf["actividades"]) == inf["totales"]["aprendices"]


def test_filtros_combinados(client):
    cid = _coord_id(client)
    cat = client.get("/api/catalogos").json()
    dep = next(d["id"] for d in cat["dimensiones"] if d["nombre"] == "Deporte y Recreación")
    est = client.get(
        "/api/estadisticas", params={"coordinacion_id": cid, "dimension_id": dep, "anio": 2026}
    ).json()
    lista = client.get(
        "/api/actividades", params={"coordinacion_id": cid, "dimension_id": dep, "anio": 2026, "page_size": 200}
    ).json()
    assert est["totales"]["actividades"] == lista["total"]
    assert est["totales"]["aprendices"] == lista["totales"]["aprendices"]
    assert all(a["dimension"] == "Deporte y Recreación" and a["anio"] == 2026 for a in lista["items"])
