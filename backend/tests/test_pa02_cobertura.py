"""PA-02: la cobertura se guarda y actualiza los totales globales."""

import pytest


def _totales(client, **params):
    return client.get("/api/estadisticas", params=params).json()["totales"]


def test_cobertura_actualiza_totales_globales(client, actividad_valida):
    antes = _totales(client)
    creada = client.post("/api/actividades", json=actividad_valida).json()
    assert creada["total_aprendices"] == 25 and creada["total_fichas"] == 1
    assert creada["coberturas"][0]["programa"] == "Análisis y Desarrollo de Software"
    assert creada["coberturas"][0]["coordinacion"] == "Coordinación Académica de Teleinformática"

    despues = _totales(client)
    assert despues["actividades"] == antes["actividades"] + 1
    assert despues["aprendices"] == antes["aprendices"] + 25
    assert despues["fichas"] == antes["fichas"] + 1


def test_cobertura_como_paso_complementario(client, actividad_valida, catalogos):
    sin_cobertura = client.post("/api/actividades", json={**actividad_valida, "coberturas": []}).json()
    assert sin_cobertura["coberturas"] == []
    antes = _totales(client)

    salud = next(c["id"] for c in catalogos["coordinaciones"] if c["nombre"] == "Coordinación Académica de Salud")
    progs = [p["id"] for p in catalogos["programas"] if p["coordinacion_id"] == salud]
    r = client.put(
        f"/api/actividades/{sin_cobertura['id']}/coberturas",
        json={
            "coberturas": [
                {"coordinacion_id": salud, "programa_id": progs[0], "aprendices": 30, "fichas": 2},
                {"coordinacion_id": salud, "programa_id": progs[1], "aprendices": 12, "fichas": 1},
            ]
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["total_aprendices"] == 42
    despues = _totales(client)
    assert despues["aprendices"] == antes["aprendices"] + 42
    assert despues["actividades_sin_cobertura"] == antes["actividades_sin_cobertura"] - 1

    # Se puede volver a registrar el mismo programa (reemplazo de la cobertura).
    r = client.put(
        f"/api/actividades/{sin_cobertura['id']}/coberturas",
        json={"coberturas": [{"coordinacion_id": salud, "programa_id": progs[0], "aprendices": 10, "fichas": 1}]},
    )
    assert r.status_code == 200
    assert _totales(client)["aprendices"] == antes["aprendices"] + 10


@pytest.mark.parametrize(
    ("cambios", "campo", "texto"),
    [
        ({"aprendices": -5}, "aprendices", "mayor o igual a 1"),
        ({"aprendices": 12.5}, "aprendices", "número entero"),
        ({"fichas": 0}, "fichas", "mayor o igual a 1"),
        ({"aprendices": "veinte"}, "aprendices", "número entero"),
    ],
)
def test_cantidades_invalidas(client, actividad_valida, cambios, campo, texto):
    fila = {**actividad_valida["coberturas"][0], **cambios}
    r = client.post("/api/actividades", json={**actividad_valida, "coberturas": [fila]})
    assert r.status_code == 422
    assert texto in r.json()["errors"][f"coberturas.0.{campo}"]


def test_fichas_no_superan_aprendices(client, actividad_valida):
    fila = {**actividad_valida["coberturas"][0], "aprendices": 3, "fichas": 4}
    r = client.post("/api/actividades", json={**actividad_valida, "coberturas": [fila]})
    assert r.status_code == 422
    assert "no pueden superar" in r.json()["errors"]["coberturas.0"]


def test_programa_debe_pertenecer_a_coordinacion(client, actividad_valida, catalogos):
    otra = next(c["id"] for c in catalogos["coordinaciones"] if c["nombre"] == "Coordinación Académica de Salud")
    fila = {**actividad_valida["coberturas"][0], "coordinacion_id": otra}
    r = client.post("/api/actividades", json={**actividad_valida, "coberturas": [fila]})
    assert r.status_code == 422
    assert "no pertenece" in r.json()["errors"]["coberturas.0.programa_id"]


def test_programa_repetido_en_la_misma_actividad(client, actividad_valida):
    fila = actividad_valida["coberturas"][0]
    r = client.post("/api/actividades", json={**actividad_valida, "coberturas": [fila, fila]})
    assert r.status_code == 422
    assert "ya fue registrado" in r.json()["errors"]["coberturas.1.programa_id"]
