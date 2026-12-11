import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import IntegrityError

from .config import get_settings
from .database import SessionLocal, inicializar_esquema
from .errores import registrar_manejadores
from .routers import actividades, auth, catalogos, estadisticas, metas
from .seed import sembrar_si_vacio, sembrar_usuarios_demo

log = logging.getLogger("bienestar")


@asynccontextmanager
async def lifespan(_: FastAPI):
    s = get_settings()
    inicializar_esquema()
    with SessionLocal() as db:
        if s.seed_on_startup:
            sembrar_si_vacio(db)
        if s.auth_mode == "local":
            try:
                sembrar_usuarios_demo(db, s.demo_password)
            except IntegrityError:
                # En una base creada con sql/ (Supabase) cada perfil exige un usuario en auth.users.
                db.rollback()
                log.warning(
                    "No se pudieron crear los usuarios demo locales: la base usa el esquema de Supabase. "
                    "Use AUTH_MODE=supabase o cree los usuarios con ci/deploy-supabase.sh."
                )
    yield


app = FastAPI(
    title="Bienestar al Aprendiz – Informes Trimestrales",
    description="API del RETO D: registro de actividades y cobertura, indicadores, dashboard e informes.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)
registrar_manejadores(app)

app.include_router(auth.router)
app.include_router(catalogos.router)
app.include_router(actividades.router)
app.include_router(estadisticas.router)
app.include_router(metas.router)


@app.get("/api/health", tags=["Sistema"])
def health():
    return {"status": "ok"}
