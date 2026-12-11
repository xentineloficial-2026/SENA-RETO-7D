"""Autenticación y control de acceso por rol (RBAC): profesional, coordinador y directivo."""

import asyncio
import threading
import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from sqlalchemy import create_engine, inspect

from app import auth as modulo_auth
from app.config import get_settings
from app.database import SessionLocal, _migraciones_ligeras
from app.eventos import Difusor
from app.models import Perfil
from app.routers import auth as router_auth
from app.seed import USUARIOS_DEMO

from .conftest import DEMO_PASSWORD, cabeceras, token_de

EMAIL = {u["rol"]: u["email"] for u in USUARIOS_DEMO}


@pytest.fixture(autouse=True)
def _limpiar_intentos():
    router_auth._INTENTOS.clear()
    yield
    router_auth._INTENTOS.clear()


# --------------------------------------------------------------------------- #
# Inicio de sesión
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("rol", ["profesional", "coordinador", "directivo"])
def test_login_exitoso_por_rol(app_vacia, rol):
    r = app_vacia.post("/api/auth/login", json={"email": EMAIL[rol], "password": DEMO_PASSWORD})
    assert r.status_code == 200, r.text
    sesion = r.json()
    assert sesion["token_type"] == "bearer"
    assert sesion["usuario"]["rol"] == rol
    yo = app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {sesion['access_token']}"}).json()
    assert yo["email"] == EMAIL[rol]
    assert yo["permisos"] == sesion["usuario"]["permisos"]


def test_login_sin_distinguir_mayusculas_en_el_correo(app_vacia):
    r = app_vacia.post("/api/auth/login", json={"email": EMAIL["directivo"].upper(), "password": DEMO_PASSWORD})
    assert r.status_code == 200


def test_login_con_contrasena_incorrecta(app_vacia):
    r = app_vacia.post("/api/auth/login", json={"email": EMAIL["coordinador"], "password": "no-es-la-clave"})
    assert r.status_code == 401
    assert r.json()["detail"] == "Correo o contraseña incorrectos."


def test_login_con_usuario_inexistente_no_revela_si_existe(app_vacia):
    r = app_vacia.post("/api/auth/login", json={"email": "nadie@example.com", "password": DEMO_PASSWORD})
    assert r.status_code == 401
    assert r.json()["detail"] == "Correo o contraseña incorrectos."


def test_login_valida_campos(app_vacia):
    r = app_vacia.post("/api/auth/login", json={"email": "sin-arroba", "password": ""})
    assert r.status_code == 422
    errores = r.json()["errors"]
    assert errores["email"] == "Ingrese un correo electrónico válido."
    assert "password" in errores


def test_bloqueo_tras_intentos_fallidos(app_vacia):
    for _ in range(5):
        app_vacia.post("/api/auth/login", json={"email": EMAIL["coordinador"], "password": "mal"})
    r = app_vacia.post("/api/auth/login", json={"email": EMAIL["coordinador"], "password": DEMO_PASSWORD})
    assert r.status_code == 429


def test_configuracion_publica_con_usuarios_demo(app_vacia):
    cfg = app_vacia.get("/api/auth/config").json()
    assert cfg["modo"] == "local"
    assert {u["rol"] for u in cfg["demo"]} == {"profesional", "coordinador", "directivo"}
    assert all(u["password"] == DEMO_PASSWORD for u in cfg["demo"])


def test_demo_desactivado_no_expone_credenciales(app_vacia, monkeypatch):
    monkeypatch.setattr(get_settings(), "demo_usuarios", False)
    assert app_vacia.get("/api/auth/config").json()["demo"] == []


# --------------------------------------------------------------------------- #
# Sesión inválida
# --------------------------------------------------------------------------- #
def test_sin_token_responde_401(app_vacia):
    r = app_vacia.get("/api/catalogos")
    assert r.status_code == 401
    assert r.json()["detail"] == "Inicie sesión para continuar."


def test_token_alterado_responde_401(app_vacia):
    token = token_de("coordinador")
    r = app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {token[:-4]}AAAA"})
    assert r.status_code == 401


def test_token_expirado_responde_401(app_vacia):
    with SessionLocal() as db:
        perfil = db.query(Perfil).filter_by(email=EMAIL["coordinador"]).one()
    claims = {"sub": perfil.id, "aud": "authenticated", "iss": "bienestar-local",
              "exp": datetime.now(timezone.utc) - timedelta(minutes=1)}
    token = jwt.encode(claims, modulo_auth.secreto_local(), algorithm="HS256")
    r = app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401
    assert "expiró" in r.json()["detail"]


def test_usuario_sin_perfil_no_tiene_acceso(app_vacia):
    claims = {"sub": str(uuid.uuid4()), "aud": "authenticated", "iss": "bienestar-local",
              "exp": datetime.now(timezone.utc) + timedelta(hours=1)}
    token = jwt.encode(claims, modulo_auth.secreto_local(), algorithm="HS256")
    r = app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403
    assert "no tiene un rol asignado" in r.json()["detail"]


# --------------------------------------------------------------------------- #
# Matriz de permisos
# --------------------------------------------------------------------------- #
MATRIZ = [
    # (método, ruta, {rol: código esperado})
    ("GET", "/api/catalogos", {"profesional": 200, "coordinador": 200, "directivo": 200}),
    ("GET", "/api/periodos", {"profesional": 200, "coordinador": 200, "directivo": 200}),
    ("GET", "/api/actividades", {"profesional": 200, "coordinador": 200, "directivo": 403}),
    ("GET", "/api/estadisticas", {"profesional": 403, "coordinador": 200, "directivo": 200}),
    ("GET", "/api/informes/trimestral?anio=2026&trimestre=2", {"profesional": 403, "coordinador": 200, "directivo": 200}),
    ("GET", "/api/metas/2026", {"profesional": 403, "coordinador": 200, "directivo": 200}),
    ("PUT", "/api/metas/2026", {"profesional": 403, "coordinador": 200, "directivo": 403}),
    ("POST", "/api/catalogos/coordinaciones", {"profesional": 403, "coordinador": 201, "directivo": 403}),
]


@pytest.mark.parametrize("metodo,ruta,esperado", MATRIZ, ids=[f"{m} {r}" for m, r, _ in MATRIZ])
@pytest.mark.parametrize("rol", ["profesional", "coordinador", "directivo"])
def test_matriz_de_permisos(app_vacia, rol, metodo, ruta, esperado):
    cuerpo = None
    if ruta.startswith("/api/metas"):
        cuerpo = {"metas": []}
    elif ruta.endswith("/coordinaciones"):
        cuerpo = {"nombre": f"Coordinación de prueba {rol}"}
    r = app_vacia.request(metodo, ruta, json=cuerpo, headers=cabeceras(rol))
    assert r.status_code == esperado[rol], r.text
    if r.status_code == 403:
        assert r.json()["detail"] == "Su rol no tiene permiso para realizar esta acción."


def test_directivo_no_puede_registrar_actividades(app_vacia, actividad_valida):
    r = app_vacia.post("/api/actividades", json=actividad_valida, headers=cabeceras("directivo"))
    assert r.status_code == 403


def test_permisos_publicados_por_rol(app_vacia):
    permisos = {rol: set(app_vacia.get("/api/auth/me", headers=cabeceras(rol)).json()["permisos"])
                for rol in ("profesional", "coordinador", "directivo")}
    assert "actividades.crear" in permisos["profesional"] and "dashboard.ver" not in permisos["profesional"]
    assert {"dashboard.ver", "informes.exportar", "configuracion.editar"} <= permisos["coordinador"]
    assert "indicadores.ver" in permisos["directivo"] and "actividades.crear" not in permisos["directivo"]


# --------------------------------------------------------------------------- #
# Propiedad de las actividades (profesional)
# --------------------------------------------------------------------------- #
def _otro_profesional() -> dict[str, str]:
    with SessionLocal() as db:
        perfil = Perfil(id=str(uuid.uuid4()), email="otro.profesional@example.com", nombre="Otro Profesional",
                        role="profesional")
        db.add(perfil)
        db.commit()
        return {"Authorization": f"Bearer {modulo_auth.emitir_token_local(perfil)[0]}"}


def test_registra_quien_crea_la_actividad(app_vacia, actividad_valida):
    creada = app_vacia.post("/api/actividades", json=actividad_valida, headers=cabeceras("profesional")).json()
    assert creada["creado_por_nombre"] == "Laura Gómez"


def test_profesional_modifica_sus_propias_actividades(app_vacia, actividad_valida):
    h = cabeceras("profesional")
    creada = app_vacia.post("/api/actividades", json=actividad_valida, headers=h).json()
    url = f"/api/actividades/{creada['id']}"
    assert app_vacia.put(url, json={**actividad_valida, "lugar": "Auditorio"}, headers=h).status_code == 200
    assert app_vacia.put(f"{url}/coberturas", json={"coberturas": []}, headers=h).status_code == 200
    assert app_vacia.delete(url, headers=h).status_code == 204


def test_profesional_no_modifica_actividades_de_otros(app_vacia, actividad_valida):
    creada = app_vacia.post("/api/actividades", json=actividad_valida, headers=cabeceras("profesional")).json()
    url = f"/api/actividades/{creada['id']}"
    otro = _otro_profesional()
    for r in (
        app_vacia.put(url, json={**actividad_valida, "lugar": "Otro"}, headers=otro),
        app_vacia.put(f"{url}/coberturas", json={"coberturas": []}, headers=otro),
        app_vacia.delete(url, headers=otro),
    ):
        assert r.status_code == 403
        assert "Solo puede modificar las actividades que usted registró" in r.json()["detail"]
    # Sigue pudiendo consultarla (histórico).
    assert app_vacia.get(url, headers=otro).status_code == 200


def test_profesional_no_modifica_registros_historicos(app_vacia):
    h = cabeceras("profesional")
    historica = app_vacia.get("/api/actividades", headers=h).json()["items"][0]
    assert historica["creado_por"] is None
    assert app_vacia.delete(f"/api/actividades/{historica['id']}", headers=h).status_code == 403


def test_coordinador_supervisa_cualquier_actividad(app_vacia, actividad_valida):
    creada = app_vacia.post("/api/actividades", json=actividad_valida, headers=cabeceras("profesional")).json()
    h = cabeceras("coordinador")
    r = app_vacia.put(f"/api/actividades/{creada['id']}", json={**actividad_valida, "lugar": "Revisado"}, headers=h)
    assert r.status_code == 200 and r.json()["lugar"] == "Revisado"
    assert app_vacia.delete(f"/api/actividades/{creada['id']}", headers=h).status_code == 204


# --------------------------------------------------------------------------- #
# Modo Supabase: validación de los tokens emitidos por Supabase Auth
# --------------------------------------------------------------------------- #
def _id_de(rol: str) -> str:
    with SessionLocal() as db:
        return db.query(Perfil).filter_by(email=EMAIL[rol]).one().id


def _claims_supabase(sub: str) -> dict:
    ahora = datetime.now(timezone.utc)
    return {"sub": sub, "aud": "authenticated", "role": "authenticated", "email": "x@example.com",
            "iss": "https://demo.supabase.co/auth/v1", "iat": ahora, "exp": ahora + timedelta(hours=1)}


def test_supabase_token_hs256(app_vacia, monkeypatch):
    secreto = "secreto-jwt-del-proyecto-supabase-para-pruebas"
    monkeypatch.setattr(get_settings(), "auth_mode", "supabase")
    monkeypatch.setattr(get_settings(), "supabase_jwt_secret", secreto)
    token = jwt.encode(_claims_supabase(_id_de("directivo")), secreto, algorithm="HS256")
    r = app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200 and r.json()["rol"] == "directivo"
    falso = jwt.encode(_claims_supabase(_id_de("directivo")), "otro-secreto-que-no-corresponde-al-proyecto", algorithm="HS256")
    assert app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {falso}"}).status_code == 401
    # En modo Supabase el login local queda deshabilitado.
    login = app_vacia.post("/api/auth/login", json={"email": EMAIL["directivo"], "password": DEMO_PASSWORD})
    assert login.status_code == 400


def test_supabase_token_asimetrico_es256(app_vacia, monkeypatch):
    privada = ec.generate_private_key(ec.SECP256R1())

    class JWKSFalso:
        def get_signing_key_from_jwt(self, _token):
            return type("Llave", (), {"key": privada.public_key()})()

    monkeypatch.setattr(get_settings(), "auth_mode", "supabase")
    monkeypatch.setattr(get_settings(), "supabase_url", "https://demo.supabase.co")
    monkeypatch.setattr(modulo_auth, "_cliente_jwks", lambda _url: JWKSFalso())
    token = jwt.encode(_claims_supabase(_id_de("coordinador")), privada, algorithm="ES256", headers={"kid": "k1"})
    r = app_vacia.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200 and r.json()["rol"] == "coordinador"


# --------------------------------------------------------------------------- #
# Tiempo real (modo local)
# --------------------------------------------------------------------------- #
def test_eventos_exige_sesion(app_vacia):
    assert app_vacia.get("/api/eventos").status_code == 422
    assert app_vacia.get("/api/eventos", params={"token": "no-valido"}).status_code == 401


def test_cambios_publican_eventos(app_vacia, actividad_valida, monkeypatch):
    publicados = []
    monkeypatch.setattr(
        "app.services.actividades.difusor.publicar", lambda tabla, tipo, id_=None: publicados.append((tabla, tipo, id_))
    )
    h = cabeceras("profesional")
    creada = app_vacia.post("/api/actividades", json=actividad_valida, headers=h).json()
    app_vacia.put(f"/api/actividades/{creada['id']}/coberturas", json={"coberturas": []}, headers=h)
    app_vacia.delete(f"/api/actividades/{creada['id']}", headers=h)
    assert publicados == [
        ("actividades", "INSERT", creada["id"]),
        ("coberturas", "UPDATE", creada["id"]),
        ("actividades", "DELETE", creada["id"]),
    ]


def test_difusor_entrega_eventos_publicados_desde_otro_hilo():
    difusor = Difusor()

    async def escenario():
        cola = difusor.suscribir()
        hilo = threading.Thread(target=difusor.publicar, args=("actividades", "INSERT", 7))
        hilo.start()
        evento = await asyncio.wait_for(cola.get(), timeout=2)
        hilo.join()
        difusor.cancelar(cola)
        return evento

    evento = asyncio.run(escenario())
    assert (evento["table"], evento["eventType"], evento["id"]) == ("actividades", "INSERT", 7)
    assert difusor.conectados == 0


# --------------------------------------------------------------------------- #
# Actualización de bases anteriores
# --------------------------------------------------------------------------- #
def test_migracion_agrega_creado_por_a_bases_antiguas(tmp_path):
    eng = create_engine(f"sqlite:///{tmp_path}/antigua.db")
    with eng.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE profiles (id CHAR(32) PRIMARY KEY)")
        conn.exec_driver_sql("CREATE TABLE actividades (id INTEGER PRIMARY KEY, nombre VARCHAR(150))")
    _migraciones_ligeras(eng)
    assert "creado_por" in {c["name"] for c in inspect(eng).get_columns("actividades")}
    _migraciones_ligeras(eng)  # idempotente


def test_usuarios_demo_de_supabase_coinciden_con_los_locales():
    """ci/deploy-supabase.sh crea en Supabase Auth los mismos usuarios demo que la API en modo local."""
    import re
    from pathlib import Path

    script = (Path(__file__).resolve().parents[2] / "ci" / "deploy-supabase.sh").read_text(encoding="utf-8")
    en_script = sorted(re.findall(r'"(profesional|coordinador|directivo)\|([^|]+)\|([^"]+)"', script))
    locales = sorted((u["rol"], u["email"], u["nombre"]) for u in USUARIOS_DEMO)
    assert en_script == locales
