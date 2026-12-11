from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import SessionLocal, inicializar_esquema
from .errores import registrar_manejadores
from .routers import actividades, catalogos, estadisticas, metas
from .seed import sembrar_si_vacio


@asynccontextmanager
async def lifespan(_: FastAPI):
    inicializar_esquema()
    if get_settings().seed_on_startup:
        with SessionLocal() as db:
            sembrar_si_vacio(db)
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

app.include_router(catalogos.router)
app.include_router(actividades.router)
app.include_router(estadisticas.router)
app.include_router(metas.router)


@app.get("/api/health", tags=["Sistema"])
def health():
    return {"status": "ok"}
