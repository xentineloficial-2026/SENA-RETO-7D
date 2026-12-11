import logging
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError

from .config import get_settings
from .database import SessionLocal, inicializar_esquema
from .errores import registrar_manejadores
from .routers import actividades, auth, catalogos, estadisticas, metas
from .seed import sembrar_si_vacio, sembrar_usuarios_demo

log = logging.getLogger("bienestar")


class OcultarToken(logging.Filter):
    """El canal /api/eventos recibe el token en la URL (EventSource no envía cabeceras).

    Este filtro lo reemplaza en el registro de accesos de uvicorn para que no quede guardado en los logs.
    """

    _PATRON = re.compile(r"((?:access_)?token=)[^&\s]+")

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(self._PATRON.sub(r"\1[oculto]", a) if isinstance(a, str) else a for a in record.args)
        elif isinstance(record.msg, str):
            record.msg = self._PATRON.sub(r"\1[oculto]", record.msg)
        return True


logging.getLogger("uvicorn.access").addFilter(OcultarToken())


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


def servir_frontend(app: FastAPI, carpeta: str) -> None:
    """Sirve el frontend compilado y devuelve index.html en las rutas de la aplicación (React Router).

    Se registra después de la API: /api/*, /docs y /openapi.json conservan sus respuestas.
    """
    raiz = Path(carpeta).resolve()
    indice = raiz / "index.html"
    if not indice.is_file():
        log.warning("FRONTEND_DIST=%s no contiene index.html: la API no servirá la interfaz web.", carpeta)
        return

    @app.api_route("/{ruta:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def aplicacion_web(ruta: str):
        if ruta == "api" or ruta.startswith("api/"):
            raise HTTPException(status_code=404, detail="Recurso no encontrado.")
        archivo = (raiz / ruta).resolve()
        if ruta and archivo.is_relative_to(raiz) and archivo.is_file():
            # Los archivos de assets/ llevan un hash en el nombre: se pueden guardar en caché sin límite.
            cache = "public, max-age=31536000, immutable" if ruta.startswith("assets/") else "no-cache"
            return FileResponse(archivo, headers={"Cache-Control": cache})
        return FileResponse(indice, headers={"Cache-Control": "no-cache"})


if get_settings().frontend_dist:
    servir_frontend(app, get_settings().frontend_dist)
