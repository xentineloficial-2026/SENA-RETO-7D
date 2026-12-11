import os
import tempfile

# La base de pruebas se configura antes de importar la aplicación.
_TMP = tempfile.mkdtemp(prefix="bienestar-test-")
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_TMP}/test.db")
os.environ["SEED_ON_STARTUP"] = "false"
os.environ["AUTH_MODE"] = "local"
os.environ["JWT_SECRET"] = "secreto-solo-para-pruebas-automaticas-0123456789"
os.environ["DEMO_PASSWORD"] = "Demo-Pruebas-2026"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.auth import emitir_token_local  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Perfil  # noqa: E402
from app.seed import USUARIOS_DEMO, sembrar  # noqa: E402

DEMO_PASSWORD = os.environ["DEMO_PASSWORD"]


def token_de(rol: str) -> str:
    email = next(u["email"] for u in USUARIOS_DEMO if u["rol"] == rol)
    with SessionLocal() as db:
        perfil = db.scalar(select(Perfil).where(Perfil.email == email))
        return emitir_token_local(perfil)[0]


def cabeceras(rol: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token_de(rol)}"}


@pytest.fixture()
def app_vacia():
    """Cliente HTTP SIN sesión sobre una base nueva con los datos semilla y los usuarios demo."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        sembrar(db)
    with TestClient(app) as c:  # el arranque crea los usuarios demo (modo local)
        yield c


@pytest.fixture()
def client(app_vacia):
    """Cliente autenticado como coordinador de Bienestar (tiene todos los permisos funcionales)."""
    app_vacia.headers.update(cabeceras("coordinador"))
    return app_vacia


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
