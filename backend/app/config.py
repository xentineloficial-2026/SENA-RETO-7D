from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración leída de variables de entorno o del archivo .env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite:///./bienestar.db"
    seed_on_startup: bool = True
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- Autenticación -------------------------------------------------------
    # local:    la API valida usuario y contraseña (tabla credenciales_locales) y emite el token.
    # supabase: el frontend inicia sesión con Supabase Auth y la API valida ese token.
    auth_mode: Literal["local", "supabase"] = "local"
    # Secreto para firmar los tokens del modo local. Si está vacío se genera uno y se guarda
    # en el archivo indicado por jwt_secret_file (ignorado por Git).
    jwt_secret: str = ""
    jwt_secret_file: str = ".secreto_jwt_local"
    jwt_horas: int = 8
    # Modo Supabase: URL del proyecto (para las llaves públicas JWKS) y, en proyectos con
    # llave JWT heredada (HS256), el "JWT Secret" del proyecto.
    supabase_url: str = ""
    supabase_jwt_secret: str = ""

    # --- Usuarios de demostración ---------------------------------------------
    # Muestra en el login los botones de acceso rápido por rol. Desactívelo en producción.
    demo_usuarios: bool = True
    demo_password: str = "Bienestar2026!"

    # --- Interfaz web ---------------------------------------------------------
    # Carpeta con el frontend compilado (frontend/dist). Si se define, la API también sirve la
    # aplicación web en la misma URL (despliegue de un solo servicio, por ejemplo en Render).
    frontend_dist: str = ""

    @field_validator("database_url")
    @classmethod
    def _usar_psycopg(cls, url: str) -> str:
        """Acepta la URL tal como la entregan Render o Supabase (postgres:// o postgresql://)."""
        for prefijo in ("postgres://", "postgresql://"):
            if url.startswith(prefijo):
                return "postgresql+psycopg://" + url[len(prefijo):]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
