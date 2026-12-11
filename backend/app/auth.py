"""Autenticación (JWT) y autorización por rol.

Dos modos (variable AUTH_MODE):
* local:    POST /api/auth/login valida la contraseña (hash scrypt) y emite un JWT HS256 firmado
            con JWT_SECRET. Sirve para desarrollo, pruebas y CI sin depender de la nube.
* supabase: el frontend inicia sesión con Supabase Auth; la API valida el access token de Supabase
            (HS256 con SUPABASE_JWT_SECRET o llaves asimétricas publicadas en JWKS).

En ambos modos el rol se lee de la tabla `profiles` (no del token), así un cambio de rol aplica
de inmediato y un usuario sin perfil no tiene acceso.
"""

import base64
import hashlib
import hmac
import os
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from .errores import ErrorNegocio
from .models import Perfil
from .permisos import NOMBRES_ROL, permisos_de, tiene

AUDIENCIA = "authenticated"
EMISOR_LOCAL = "bienestar-local"


class NoAutenticado(ErrorNegocio):
    def __init__(self, detail: str = "Inicie sesión para continuar."):
        super().__init__(detail, status_code=401)


class SinPermiso(ErrorNegocio):
    def __init__(self, detail: str = "Su rol no tiene permiso para realizar esta acción."):
        super().__init__(detail, status_code=403)


@dataclass(frozen=True)
class Usuario:
    id: str
    email: str
    nombre: str
    rol: str

    @property
    def permisos(self) -> frozenset[str]:
        return permisos_de(self.rol)

    def puede(self, permiso: str) -> bool:
        return tiene(self.rol, permiso)

    def como_dict(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "nombre": self.nombre,
            "rol": self.rol,
            "rol_nombre": NOMBRES_ROL[self.rol],
            "permisos": sorted(self.permisos),
        }


# --------------------------------------------------------------------------- #
# Contraseñas (modo local)
# --------------------------------------------------------------------------- #
_SCRYPT = {"n": 2**14, "r": 8, "p": 1}


def hash_password(password: str) -> str:
    sal = os.urandom(16)
    h = hashlib.scrypt(password.encode(), salt=sal, dklen=32, **_SCRYPT)
    return "scrypt$" + base64.b64encode(sal).decode() + "$" + base64.b64encode(h).decode()


def verificar_password(password: str, almacenado: str) -> bool:
    try:
        esquema, sal_b64, hash_b64 = almacenado.split("$")
    except ValueError:
        return False
    if esquema != "scrypt":
        return False
    h = hashlib.scrypt(password.encode(), salt=base64.b64decode(sal_b64), dklen=32, **_SCRYPT)
    return hmac.compare_digest(h, base64.b64decode(hash_b64))


# --------------------------------------------------------------------------- #
# Tokens
# --------------------------------------------------------------------------- #
@lru_cache
def _secreto_local(configurado: str, archivo: str) -> str:
    if configurado:
        if len(configurado) < 32:
            raise RuntimeError("JWT_SECRET debe tener al menos 32 caracteres.")
        return configurado
    ruta = Path(archivo)
    if ruta.exists():
        return ruta.read_text().strip()
    nuevo = secrets.token_urlsafe(48)
    ruta.write_text(nuevo)
    try:
        ruta.chmod(0o600)
    except OSError:  # pragma: no cover - sistemas de archivos sin permisos POSIX
        pass
    return nuevo


def secreto_local() -> str:
    s = get_settings()
    return _secreto_local(s.jwt_secret, s.jwt_secret_file)


def emitir_token_local(perfil: Perfil) -> tuple[str, datetime]:
    ahora = datetime.now(timezone.utc)
    expira = ahora + timedelta(hours=get_settings().jwt_horas)
    claims = {
        "sub": str(perfil.id),
        "email": perfil.email,
        "aud": AUDIENCIA,
        "role": "authenticated",
        "iss": EMISOR_LOCAL,
        "iat": int(ahora.timestamp()),
        "exp": int(expira.timestamp()),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(claims, secreto_local(), algorithm="HS256"), expira


@lru_cache
def _cliente_jwks(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=3600)


def decodificar_token(token: str) -> dict:
    """Valida firma, audiencia y vigencia. Lanza NoAutenticado si el token no es válido."""
    s = get_settings()
    opciones = {"require": ["sub", "exp"]}
    try:
        if s.auth_mode == "local":
            return jwt.decode(token, secreto_local(), algorithms=["HS256"], audience=AUDIENCIA,
                              issuer=EMISOR_LOCAL, options=opciones)
        alg = jwt.get_unverified_header(token).get("alg")
        if alg == "HS256":
            if not s.supabase_jwt_secret:
                raise NoAutenticado("La API no tiene configurado SUPABASE_JWT_SECRET para validar la sesión.")
            return jwt.decode(token, s.supabase_jwt_secret, algorithms=["HS256"], audience=AUDIENCIA,
                              options=opciones)
        if not s.supabase_url:
            raise NoAutenticado("La API no tiene configurado SUPABASE_URL para validar la sesión.")
        llave = _cliente_jwks(s.supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json").get_signing_key_from_jwt(token)
        return jwt.decode(token, llave.key, algorithms=["ES256", "RS256"], audience=AUDIENCIA, options=opciones)
    except jwt.ExpiredSignatureError as exc:
        raise NoAutenticado("La sesión expiró. Inicie sesión de nuevo.") from exc
    except (jwt.InvalidTokenError, jwt.PyJWKClientError) as exc:
        raise NoAutenticado("La sesión no es válida. Inicie sesión de nuevo.") from exc


def usuario_desde_token(db: Session, token: str) -> Usuario:
    claims = decodificar_token(token)
    perfil = db.get(Perfil, str(claims["sub"]))
    if perfil is None or not perfil.activo:
        raise SinPermiso("Su usuario no tiene un rol asignado en el sistema. Contacte al coordinador de Bienestar.")
    return Usuario(id=str(perfil.id), email=perfil.email, nombre=perfil.nombre, rol=perfil.role)


# --------------------------------------------------------------------------- #
# Dependencias de FastAPI
# --------------------------------------------------------------------------- #
_bearer = HTTPBearer(auto_error=False)


def usuario_actual(
    credenciales: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> Usuario:
    if credenciales is None or credenciales.scheme.lower() != "bearer":
        raise NoAutenticado()
    return usuario_desde_token(db, credenciales.credentials)


def requiere(permiso: str):
    """Dependencia que exige un permiso de la matriz de roles (`app/permisos.py`)."""

    def _dep(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
        if not usuario.puede(permiso):
            raise SinPermiso()
        return usuario

    return _dep
