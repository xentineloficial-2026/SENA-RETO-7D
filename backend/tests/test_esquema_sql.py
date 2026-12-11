"""El esquema de sql/ (el que se ejecuta en Supabase) es compatible con la API.

Se ejecuta solo si SQL_SCHEMA_DB_URL apunta a una base PostgreSQL preparada con
ci/supabase-shim.sql, sql/001_esquema.sql, sql/002_rls.sql, sql/003_realtime.sql y sql/seed.sql
(el job "supabase-sql" del CI lo hace). Comprueba:
  1. que tablas, columnas, tipos, restricciones e índices coinciden con backend/app/models.py;
  2. que la API funciona en modo AUTH_MODE=supabase sobre ese esquema, con perfiles creados por el
     trigger de auth.users y tokens firmados como los emite Supabase Auth.
"""

import os
import time
import uuid
from datetime import date

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CheckConstraint, UniqueConstraint

from app import models  # noqa: F401  (registra los modelos)
from app.config import get_settings
from app.database import Base, get_db
from app.main import app

URL = os.environ.get("SQL_SCHEMA_DB_URL")
pytestmark = pytest.mark.skipif(not URL, reason="Defina SQL_SCHEMA_DB_URL para validar los scripts de sql/")

SECRETO_SUPABASE = "secreto-jwt-de-supabase-para-pruebas-0123456789"


@pytest.fixture(scope="module")
def motor():
    eng = create_engine(URL, pool_pre_ping=True)
    yield eng
    eng.dispose()


def _tipo(t) -> str:
    return t.compile(dialect=postgresql.dialect()).upper()


def test_tablas_columnas_y_tipos_coinciden_con_los_modelos(motor):
    insp = inspect(motor)
    existentes = set(insp.get_table_names(schema="public"))
    for tabla in Base.metadata.sorted_tables:
        assert tabla.name in existentes, f"Falta la tabla {tabla.name} en sql/001_esquema.sql"
        columnas = {c["name"]: c for c in insp.get_columns(tabla.name, schema="public")}
        for col in tabla.columns:
            assert col.name in columnas, f"Falta la columna {tabla.name}.{col.name}"
            real = columnas[col.name]
            assert _tipo(real["type"]) == _tipo(col.type), f"Tipo distinto en {tabla.name}.{col.name}"
            assert real["nullable"] == col.nullable, f"Nulabilidad distinta en {tabla.name}.{col.name}"


def test_restricciones_e_indices_con_los_mismos_nombres(motor):
    insp = inspect(motor)
    for tabla in Base.metadata.sorted_tables:
        checks = {c["name"] for c in insp.get_check_constraints(tabla.name, schema="public")}
        unicas = {c["name"] for c in insp.get_unique_constraints(tabla.name, schema="public")}
        indices = {i["name"] for i in insp.get_indexes(tabla.name, schema="public")}
        for r in tabla.constraints:
            if isinstance(r, CheckConstraint) and r.name:
                assert r.name in checks, f"Falta la restricción {r.name}"
            if isinstance(r, UniqueConstraint) and isinstance(r.name, str):
                assert r.name in unicas, f"Falta la restricción {r.name}"
        for idx in tabla.indexes:
            assert idx.name in indices, f"Falta el índice {idx.name}"
        claves = {(tuple(fk["constrained_columns"]), fk["referred_table"])
                  for fk in insp.get_foreign_keys(tabla.name, schema="public")}
        for fk in tabla.foreign_keys:
            assert ((fk.parent.name,), fk.column.table.name) in claves, f"Falta la FK {tabla.name}.{fk.parent.name}"


def test_semilla_sql_equivale_a_la_semilla_de_la_api(motor, tmp_path):
    """sql/seed.sql produce los mismos registros que la semilla que usa la API (app.seed.sembrar)."""
    from app.database import build_engine  # noqa: PLC0415
    from app.seed import sembrar  # noqa: PLC0415

    local = build_engine(f"sqlite:///{tmp_path}/semilla.db")
    Base.metadata.create_all(bind=local)
    with sessionmaker(bind=local)() as db:
        sembrar(db)
    tablas = ["dimensiones", "tipos_actividad", "coordinaciones", "programas_formacion", "metas"]
    with local.connect() as a, motor.connect() as b:
        for t in tablas:
            assert a.scalar(text(f"select count(*) from {t}")) == b.scalar(text(f"select count(*) from public.{t}")), t
        consulta = "select count(*), coalesce(sum(aprendices), 0), coalesce(sum(fichas), 0) from coberturas"
        assert tuple(a.execute(text(consulta)).one()) == tuple(
            b.execute(text(consulta.replace("coberturas", "public.coberturas c join public.actividades x "
                                            "on x.id = c.actividad_id where x.creado_por is null"))).one())
        assert a.scalar(text("select count(*) from actividades")) == b.scalar(
            text("select count(*) from public.actividades where creado_por is null"))
    local.dispose()


@pytest.fixture()
def api_supabase(motor, monkeypatch):
    """Cliente de la API en modo Supabase sobre el esquema de sql/, con 3 usuarios creados en auth.users."""
    s = get_settings()
    monkeypatch.setattr(s, "auth_mode", "supabase")
    monkeypatch.setattr(s, "supabase_jwt_secret", SECRETO_SUPABASE)
    monkeypatch.setattr(s, "supabase_url", "")
    sesiones = sessionmaker(bind=motor, autoflush=False, expire_on_commit=False)

    def db_supabase():
        db = sesiones()
        try:
            yield db
        finally:
            db.close()

    sufijo = uuid.uuid4().hex[:8]
    usuarios = {rol: str(uuid.uuid4()) for rol in ("profesional", "coordinador", "directivo")}
    with motor.begin() as c:
        for rol, uid in usuarios.items():
            c.execute(
                text("insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) "
                     "values (:id, :email, cast(:app as jsonb), cast(:usr as jsonb))"),
                {"id": uid, "email": f"{rol}.{sufijo}@prueba.test",
                 "app": f'{{"role": "{rol}"}}', "usr": f'{{"nombre": "{rol.title()} de prueba"}}'},
            )
    app.dependency_overrides[get_db] = db_supabase
    try:
        yield TestClient(app), usuarios  # sin "with": no ejecuta el arranque sobre la base de pruebas local
    finally:
        app.dependency_overrides.pop(get_db, None)
        with motor.begin() as c:
            c.execute(text("delete from public.actividades where creado_por = any(cast(:ids as uuid[]))"),
                      {"ids": list(usuarios.values())})
            c.execute(text("delete from auth.users where id = any(cast(:ids as uuid[]))"),
                      {"ids": list(usuarios.values())})


def _token_supabase(uid: str) -> dict[str, str]:
    ahora = int(time.time())
    claims = {"sub": uid, "aud": "authenticated", "role": "authenticated", "iat": ahora, "exp": ahora + 600}
    return {"Authorization": f"Bearer {jwt.encode(claims, SECRETO_SUPABASE, algorithm='HS256')}"}


def test_api_en_modo_supabase_sobre_el_esquema_sql(api_supabase):
    cliente, usuarios = api_supabase
    for rol, uid in usuarios.items():
        yo = cliente.get("/api/auth/me", headers=_token_supabase(uid))
        assert yo.status_code == 200, yo.text
        assert yo.json()["rol"] == rol

    prof = _token_supabase(usuarios["profesional"])
    cat = cliente.get("/api/catalogos", headers=prof).json()
    programa = cat["programas"][0]
    datos = {
        "nombre": "Actividad sobre el esquema de Supabase",
        "objetivo": "Comprobar que la API registra sobre las tablas creadas con sql/001_esquema.sql.",
        "dimension_id": cat["dimensiones"][0]["id"],
        "tipo_actividad_id": cat["tipos_actividad"][0]["id"],
        "fecha": date.today().isoformat(),
        "coberturas": [{"coordinacion_id": programa["coordinacion_id"], "programa_id": programa["id"],
                        "aprendices": 20, "fichas": 1}],
    }
    creada = cliente.post("/api/actividades", json=datos, headers=prof)
    assert creada.status_code == 201, creada.text
    assert creada.json()["creado_por"] == usuarios["profesional"]
    assert creada.json()["total_aprendices"] == 20

    directivo = _token_supabase(usuarios["directivo"])
    assert cliente.post("/api/actividades", json=datos, headers=directivo).status_code == 403
    hoy = date.today()
    trimestre = (hoy.month - 1) // 3 + 1
    informe = cliente.get(f"/api/informes/trimestral?anio={hoy.year}&trimestre={trimestre}", headers=directivo)
    assert informe.status_code == 200, informe.text

    coord = _token_supabase(usuarios["coordinador"])
    stats = cliente.get(f"/api/estadisticas?anio={hoy.year}", headers=coord)
    assert stats.status_code == 200, stats.text
    assert cliente.delete(f"/api/actividades/{creada.json()['id']}", headers=coord).status_code == 204


def test_usuario_de_supabase_sin_rol_no_tiene_acceso(api_supabase, motor):
    cliente, _ = api_supabase
    uid = str(uuid.uuid4())
    with motor.begin() as c:
        c.execute(text("insert into auth.users (id, email) values (:id, :email)"),
                  {"id": uid, "email": f"sinrol.{uid[:8]}@prueba.test"})
    try:
        r = cliente.get("/api/actividades", headers=_token_supabase(uid))
        assert r.status_code == 403
        assert "rol asignado" in r.json()["detail"]
    finally:
        with motor.begin() as c:
            c.execute(text("delete from auth.users where id = :id"), {"id": uid})
