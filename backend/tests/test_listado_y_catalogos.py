"""Listado histórico (buscador, orden, paginación) y administración de catálogos."""


def test_buscador_por_texto_y_programa(client):
    r = client.get("/api/actividades", params={"q": "inducción"}).json()
    assert r["total"] == 4
    r = client.get("/api/actividades", params={"q": "primera infancia"}).json()
    assert r["total"] > 0  # coincide por nombre del programa impactado


def test_paginacion_y_orden(client):
    p1 = client.get("/api/actividades", params={"page_size": 5, "page": 1, "orden": "aprendices"}).json()
    p2 = client.get("/api/actividades", params={"page_size": 5, "page": 2, "orden": "aprendices"}).json()
    assert len(p1["items"]) == 5 and len(p2["items"]) == 5
    valores = [a["total_aprendices"] for a in p1["items"] + p2["items"]]
    assert valores == sorted(valores, reverse=True)
    asc = client.get("/api/actividades", params={"orden": "fecha", "direccion": "asc", "page_size": 3}).json()
    assert asc["items"][0]["fecha"] == "2025-02-12"


def test_crear_coordinacion_y_programa(client):
    r = client.post("/api/catalogos/coordinaciones", json={"nombre": "Coordinación de Formación Complementaria"})
    assert r.status_code == 201
    cid = r.json()["id"]
    r = client.post(
        "/api/catalogos/programas",
        json={"nombre": "Inglés básico para el trabajo", "nivel": "Técnico", "coordinacion_id": cid},
    )
    assert r.status_code == 201
    assert client.post("/api/catalogos/coordinaciones", json={"nombre": "Coordinación de formación complementaria"}).status_code == 409
    r = client.post("/api/catalogos/programas", json={"nombre": "Otro programa", "nivel": "Doctorado", "coordinacion_id": cid})
    assert r.status_code == 422 and "nivel" in r.json()["errors"]
