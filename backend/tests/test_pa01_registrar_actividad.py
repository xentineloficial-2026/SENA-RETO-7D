"""PA-01: la actividad se valida y queda almacenada con su dimensión, fecha y tipo."""

from datetime import date, timedelta


def test_registra_y_almacena_actividad(client, actividad_valida):
    r = client.post("/api/actividades", json=actividad_valida)
    assert r.status_code == 201, r.text
    creada = r.json()
    assert creada["dimension"] == "Salud"
    assert creada["tipo_actividad"] == "Taller"
    assert creada["fecha"] == "2026-08-20"
    # Trimestre y año derivados automáticamente de la fecha.
    assert (creada["anio"], creada["trimestre"], creada["periodo"]) == (2026, 3, "2026-Q3")

    detalle = client.get(f"/api/actividades/{creada['id']}").json()
    assert detalle["nombre"] == actividad_valida["nombre"]
    assert detalle["objetivo"] == actividad_valida["objetivo"]

    listado = client.get("/api/actividades", params={"q": "prueba de autocuidado"}).json()
    assert listado["total"] == 1


def test_campos_obligatorios(client):
    r = client.post("/api/actividades", json={})
    assert r.status_code == 422
    errores = r.json()["errors"]
    for campo in ("nombre", "objetivo", "dimension_id", "tipo_actividad_id", "fecha"):
        assert errores[campo] == "Este campo es obligatorio."


def test_longitudes_y_espacios(client, actividad_valida):
    r = client.post("/api/actividades", json={**actividad_valida, "nombre": "  ab  ", "objetivo": "corto"})
    assert r.status_code == 422
    assert "al menos 5" in r.json()["errors"]["nombre"]
    assert "al menos 10" in r.json()["errors"]["objetivo"]


def test_fecha_futura_rechazada(client, actividad_valida):
    manana = (date.today() + timedelta(days=1)).isoformat()
    r = client.post("/api/actividades", json={**actividad_valida, "fecha": manana})
    assert r.status_code == 422
    assert "futura" in r.json()["errors"]["fecha"]


def test_dimension_y_tipo_inexistentes(client, actividad_valida):
    r = client.post("/api/actividades", json={**actividad_valida, "dimension_id": 999, "tipo_actividad_id": 999})
    assert r.status_code == 422
    assert set(r.json()["errors"]) == {"dimension_id", "tipo_actividad_id"}


def test_duplicado_mismo_nombre_y_fecha(client, actividad_valida):
    assert client.post("/api/actividades", json=actividad_valida).status_code == 201
    dup = {**actividad_valida, "nombre": actividad_valida["nombre"].upper()}
    r = client.post("/api/actividades", json=dup)
    assert r.status_code == 409
    assert "nombre" in r.json()["errors"]


def test_editar_recalcula_trimestre(client, actividad_valida):
    creada = client.post("/api/actividades", json=actividad_valida).json()
    r = client.put(f"/api/actividades/{creada['id']}", json={**actividad_valida, "fecha": "2026-02-10"})
    assert r.status_code == 200
    assert r.json()["periodo"] == "2026-Q1"


def test_eliminar(client, actividad_valida):
    creada = client.post("/api/actividades", json=actividad_valida).json()
    assert client.delete(f"/api/actividades/{creada['id']}").status_code == 204
    assert client.get(f"/api/actividades/{creada['id']}").status_code == 404
