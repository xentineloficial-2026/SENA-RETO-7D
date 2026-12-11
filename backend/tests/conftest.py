import os
import tempfile

# La base de pruebas se configura antes de importar la aplicación.
_TMP = tempfile.mkdtemp(prefix="bienestar-test-")
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_TMP}/test.db")
os.environ["SEED_ON_STARTUP"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import sembrar  # noqa: E402


@pytest.fixture()
def client():
    """Cliente HTTP sobre una base nueva con los datos semilla."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        sembrar(db)
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def catalogos(client):
    return client.get("/api/catalogos").json()


def id_por_nombre(items: list[dict], nombre: str) -> int:
    return next(i["id"] for i in items if i["nombre"] == nombre)


@pytest.fixture()
def actividad_valida(catalogos):
    """Payload válido de actividad con una fila de cobertura."""
    coord = id_por_nombre(catalogos["coordinaciones"], "Coordinación Académica de Teleinformática")
    prog = next(p["id"] for p in catalogos["programas"] if p["nombre"] == "Análisis y Desarrollo de Software")
    return {
        "nombre": "Taller de prueba de autocuidado",
        "objetivo": "Verificar el registro completo de una actividad de bienestar.",
        "dimension_id": id_por_nombre(catalogos["dimensiones"], "Salud"),
        "tipo_actividad_id": id_por_nombre(catalogos["tipos_actividad"], "Taller"),
        "fecha": "2026-08-20",
        "responsable": "Psicología",
        "lugar": "Aula 204",
        "coberturas": [{"coordinacion_id": coord, "programa_id": prog, "aprendices": 25, "fichas": 1}],
    }
