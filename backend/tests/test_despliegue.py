"""Despliegue en un solo servicio (Render): URL de la base y frontend servido por la API."""

import logging

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import OcultarToken, servir_frontend


def test_la_url_de_render_o_supabase_usa_el_driver_psycopg():
    assert Settings(database_url="postgres://u:clave@dpg-x/bd").database_url == "postgresql+psycopg://u:clave@dpg-x/bd"
    assert (
        Settings(database_url="postgresql://u:clave@host:5432/bd?sslmode=require").database_url
        == "postgresql+psycopg://u:clave@host:5432/bd?sslmode=require"
    )
    assert Settings(database_url="postgresql+psycopg://u@h/bd").database_url == "postgresql+psycopg://u@h/bd"
    assert Settings(database_url="sqlite:///./bienestar.db").database_url == "sqlite:///./bienestar.db"


def _app_con_frontend(tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><div id=root></div>", encoding="utf-8")
    (dist / "assets" / "index-abc123.js").write_text("console.log('ok')", encoding="utf-8")
    (tmp_path / "secreto.txt").write_text("no debe servirse", encoding="utf-8")

    app = FastAPI()

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    servir_frontend(app, str(dist))
    return TestClient(app)


def test_sirve_la_aplicacion_y_sus_rutas_internas(tmp_path):
    client = _app_con_frontend(tmp_path)
    for ruta in ("/", "/login", "/indicadores", "/actividades/12"):
        r = client.get(ruta)
        assert r.status_code == 200, ruta
        assert "id=root" in r.text
        assert r.headers["cache-control"] == "no-cache"

    assert client.head("/").status_code == 200  # Render y los monitores de disponibilidad usan HEAD

    r = client.get("/assets/index-abc123.js")
    assert r.status_code == 200 and "console.log" in r.text
    assert "immutable" in r.headers["cache-control"]


def test_la_api_conserva_sus_respuestas(tmp_path):
    client = _app_con_frontend(tmp_path)
    assert client.get("/api/health").json() == {"status": "ok"}
    r = client.get("/api/no-existe")
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/json")


def test_no_sirve_archivos_fuera_de_la_carpeta(tmp_path):
    client = _app_con_frontend(tmp_path)
    for ruta in ("/../secreto.txt", "/%2e%2e/secreto.txt", "/assets/../../secreto.txt"):
        r = client.get(ruta)
        assert "no debe servirse" not in r.text, ruta


def test_sin_index_html_no_registra_la_ruta(tmp_path):
    app = FastAPI()
    servir_frontend(app, str(tmp_path / "no-existe"))
    assert TestClient(app).get("/").status_code == 404


def test_el_token_del_canal_en_vivo_no_queda_en_los_registros():
    registro = logging.LogRecord(
        "uvicorn.access", logging.INFO, __file__, 1, '%s - "%s %s HTTP/%s" %d',
        ("1.2.3.4:0", "GET", "/api/eventos?token=eyJhbGciOi.xyz.abc&otro=1", "1.1", 200), None,
    )
    assert OcultarToken().filter(registro) is True
    mensaje = registro.getMessage()
    assert "eyJhbGciOi" not in mensaje
    assert "/api/eventos?token=[oculto]&otro=1" in mensaje
    assert "uvicorn.access" in [n for n in logging.Logger.manager.loggerDict if n == "uvicorn.access"]
    assert any(isinstance(f, OcultarToken) for f in logging.getLogger("uvicorn.access").filters)
