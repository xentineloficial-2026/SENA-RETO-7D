from collections.abc import Iterator

from sqlalchemy import create_engine, event, inspect
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


def build_engine(url: str) -> Engine:
    kwargs: dict = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    engine = create_engine(url, **kwargs)
    if url.startswith("sqlite"):
        # SQLite no aplica claves foráneas a menos que se active por conexión.
        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _record):  # pragma: no cover - trivial
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

    return engine


engine = build_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def inicializar_esquema() -> None:
    """Crea las tablas que falten.

    En PostgreSQL/Supabase además activa Row Level Security en cada tabla: así la API REST
    automática de Supabase (rol `anon`) no puede leer ni escribir los datos directamente;
    el backend se conecta como propietario de las tablas y no se ve afectado.
    """
    from . import models  # noqa: F401  (registra los modelos en Base.metadata)

    Base.metadata.create_all(bind=engine)
    _migraciones_ligeras()
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            for tabla in Base.metadata.sorted_tables:
                conn.exec_driver_sql(f'ALTER TABLE "{tabla.name}" ENABLE ROW LEVEL SECURITY')


def _migraciones_ligeras(eng: Engine | None = None) -> None:
    """Agrega columnas nuevas a bases creadas con versiones anteriores (create_all no altera tablas)."""
    eng = eng or engine
    columnas = {c["name"] for c in inspect(eng).get_columns("actividades")}
    if "creado_por" not in columnas:
        tipo = "uuid" if eng.dialect.name == "postgresql" else "CHAR(32)"
        with eng.begin() as conn:
            conn.exec_driver_sql(
                f"ALTER TABLE actividades ADD COLUMN creado_por {tipo} REFERENCES profiles(id) ON DELETE SET NULL"
            )
