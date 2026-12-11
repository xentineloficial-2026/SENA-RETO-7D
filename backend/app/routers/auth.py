import asyncio
import json
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import (
    Usuario,
    emitir_token_local,
    usuario_actual,
    usuario_desde_token,
    verificar_password,
)
from ..config import get_settings
from ..database import SessionLocal, get_db
from ..errores import ErrorNegocio
from ..eventos import difusor
from ..models import CredencialLocal, Perfil
from ..permisos import NOMBRES_ROL
from ..schemas import AuthConfigOut, LoginIn, SesionOut, UsuarioOut
from ..seed import USUARIOS_DEMO

router = APIRouter(prefix="/api", tags=["Autenticación y tiempo real"])

# Freno simple contra fuerza bruta: 5 intentos fallidos por correo en 5 minutos.
_INTENTOS: dict[str, deque] = defaultdict(deque)
_MAX_INTENTOS, _VENTANA_S = 5, 300


def _bloqueado(clave: str) -> bool:
    ahora, intentos = time.monotonic(), _INTENTOS[clave]
    while intentos and ahora - intentos[0] > _VENTANA_S:
        intentos.popleft()
    return len(intentos) >= _MAX_INTENTOS


@router.get("/auth/config", response_model=AuthConfigOut, summary="Modo de autenticación y usuarios de demostración")
def configuracion_auth():
    s = get_settings()
    demo = []
    if s.demo_usuarios:
        demo = [
            {"rol": u["rol"], "rol_nombre": NOMBRES_ROL[u["rol"]], "nombre": u["nombre"], "email": u["email"],
             "password": s.demo_password}
            for u in USUARIOS_DEMO
        ]
    return {"modo": s.auth_mode, "demo": demo}


@router.post("/auth/login", response_model=SesionOut, summary="Iniciar sesión (modo local)")
def login(datos: LoginIn, db: Session = Depends(get_db)):
    if get_settings().auth_mode != "local":
        raise ErrorNegocio("Esta instalación usa Supabase Auth: inicie sesión desde la aplicación web.", status_code=400)
    clave = datos.email.lower()
    if _bloqueado(clave):
        raise ErrorNegocio("Demasiados intentos fallidos. Espere unos minutos e intente de nuevo.", status_code=429)
    perfil = db.scalar(select(Perfil).where(func.lower(Perfil.email) == clave))
    cred = db.get(CredencialLocal, perfil.id) if perfil else None
    if perfil is None or cred is None or not perfil.activo or not verificar_password(datos.password, cred.password_hash):
        _INTENTOS[clave].append(time.monotonic())
        raise ErrorNegocio("Correo o contraseña incorrectos.", status_code=401)
    _INTENTOS.pop(clave, None)
    token, expira = emitir_token_local(perfil)
    usuario = Usuario(id=str(perfil.id), email=perfil.email, nombre=perfil.nombre, rol=perfil.role)
    return {"access_token": token, "token_type": "bearer", "expira_en": expira, "usuario": usuario.como_dict()}


@router.get("/auth/me", response_model=UsuarioOut, summary="Usuario autenticado, rol y permisos")
def yo(usuario: Usuario = Depends(usuario_actual)):
    return usuario.como_dict()


@router.get("/eventos", summary="Cambios en tiempo real (Server-Sent Events, modo local)")
async def eventos(request: Request, token: str = Query(..., description="Access token (EventSource no envía cabeceras)")):
    # La sesión se valida al conectar y se cierra de inmediato: el flujo no retiene conexiones a la base.
    def _validar() -> Usuario:
        with SessionLocal() as db:
            return usuario_desde_token(db, token)

    await asyncio.to_thread(_validar)
    cola = difusor.suscribir()

    async def flujo():
        try:
            yield "retry: 3000\nevent: conectado\ndata: {}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    evento = await asyncio.wait_for(cola.get(), timeout=15)
                    yield f"event: cambio\ndata: {json.dumps(evento)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            difusor.cancelar(cola)

    return StreamingResponse(
        flujo(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )
