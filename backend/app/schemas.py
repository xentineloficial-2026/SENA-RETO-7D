"""Esquemas Pydantic: validación de entradas y contratos de salida de la API."""

from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

FECHA_MINIMA = date(2000, 1, 1)


def _texto_opcional(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split())
    return v or None


# --------------------------------------------------------------------------- #
# Catálogos
# --------------------------------------------------------------------------- #
class DimensionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    descripcion: str


class CatalogoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str


class ProgramaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    nivel: str
    coordinacion_id: int


class CatalogosOut(BaseModel):
    dimensiones: list[DimensionOut]
    tipos_actividad: list[CatalogoOut]
    coordinaciones: list[CatalogoOut]
    programas: list[ProgramaOut]


class CoordinacionIn(BaseModel):
    nombre: str = Field(min_length=5, max_length=120)

    @field_validator("nombre", mode="before")
    @classmethod
    def _limpiar(cls, v):
        return " ".join(v.split()) if isinstance(v, str) else v


NIVELES_FORMACION = ("Auxiliar", "Operario", "Técnico", "Tecnólogo", "Especialización tecnológica")


class ProgramaIn(BaseModel):
    nombre: str = Field(min_length=5, max_length=150)
    nivel: str
    coordinacion_id: int = Field(gt=0)

    @field_validator("nombre", mode="before")
    @classmethod
    def _limpiar(cls, v):
        return " ".join(v.split()) if isinstance(v, str) else v

    @field_validator("nivel")
    @classmethod
    def _nivel(cls, v: str) -> str:
        if v not in NIVELES_FORMACION:
            raise ValueError("Nivel no válido. Opciones: " + ", ".join(NIVELES_FORMACION) + ".")
        return v


# --------------------------------------------------------------------------- #
# Cobertura (HU-02)
# --------------------------------------------------------------------------- #
class CoberturaIn(BaseModel):
    coordinacion_id: int = Field(gt=0)
    programa_id: int = Field(gt=0)
    aprendices: Annotated[int, Field(strict=True, ge=1, le=100_000)]
    fichas: Annotated[int, Field(strict=True, ge=1, le=5_000)]

    @model_validator(mode="after")
    def _fichas_vs_aprendices(self):
        if self.fichas > self.aprendices:
            raise ValueError("Las fichas impactadas no pueden superar a los aprendices impactados.")
        return self


class CoberturaOut(BaseModel):
    id: int
    coordinacion_id: int
    coordinacion: str
    programa_id: int
    programa: str
    nivel: str
    aprendices: int
    fichas: int


class CoberturasIn(BaseModel):
    coberturas: list[CoberturaIn] = Field(default_factory=list, max_length=50)


# --------------------------------------------------------------------------- #
# Actividad (HU-01)
# --------------------------------------------------------------------------- #
class ActividadIn(BaseModel):
    nombre: str = Field(min_length=5, max_length=150)
    objetivo: str = Field(min_length=10, max_length=1000)
    dimension_id: int = Field(gt=0)
    tipo_actividad_id: int = Field(gt=0)
    fecha: date
    responsable: str | None = Field(default=None, max_length=120)
    lugar: str | None = Field(default=None, max_length=120)
    coberturas: list[CoberturaIn] = Field(default_factory=list, max_length=50)

    @field_validator("nombre", "objetivo", mode="before")
    @classmethod
    def _limpiar(cls, v):
        return " ".join(v.split()) if isinstance(v, str) else v

    @field_validator("responsable", "lugar", mode="before")
    @classmethod
    def _limpiar_opcional(cls, v):
        return _texto_opcional(v) if isinstance(v, str) or v is None else v

    @field_validator("fecha")
    @classmethod
    def _fecha_valida(cls, v: date) -> date:
        if v < FECHA_MINIMA:
            raise ValueError("La fecha no puede ser anterior al año 2000.")
        if v > date.today():
            raise ValueError("La fecha de realización no puede ser futura.")
        return v


class ActividadOut(BaseModel):
    id: int
    nombre: str
    objetivo: str
    dimension_id: int
    dimension: str
    tipo_actividad_id: int
    tipo_actividad: str
    fecha: date
    anio: int
    trimestre: int
    periodo: str
    responsable: str | None
    lugar: str | None
    creado_por: str | None
    creado_por_nombre: str | None
    coberturas: list[CoberturaOut]
    total_aprendices: int
    total_fichas: int
    creado_en: datetime
    actualizado_en: datetime


class TotalesListado(BaseModel):
    actividades: int
    aprendices: int
    fichas: int


class ActividadesPagina(BaseModel):
    items: list[ActividadOut]
    total: int
    page: int
    page_size: int
    totales: TotalesListado


# --------------------------------------------------------------------------- #
# Metas
# --------------------------------------------------------------------------- #
class MetaIn(BaseModel):
    trimestre: int = Field(ge=1, le=4)
    dimension_id: int = Field(gt=0)
    meta_actividades: Annotated[int, Field(strict=True, ge=0, le=10_000)]
    meta_aprendices: Annotated[int, Field(strict=True, ge=0, le=1_000_000)]


class MetasIn(BaseModel):
    metas: list[MetaIn] = Field(max_length=200)


class MetaOut(BaseModel):
    anio: int
    trimestre: int
    dimension_id: int
    dimension: str
    meta_actividades: int
    meta_aprendices: int


class PeriodosOut(BaseModel):
    anios: list[int]
    actual: dict[str, int]


# --------------------------------------------------------------------------- #
# Autenticación
# --------------------------------------------------------------------------- #
class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email", mode="before")
    @classmethod
    def _email(cls, v):
        if isinstance(v, str):
            v = v.strip()
            if "@" not in v or v.startswith("@") or v.endswith("@"):
                raise ValueError("Ingrese un correo electrónico válido.")
        return v


class UsuarioOut(BaseModel):
    id: str
    email: str
    nombre: str
    rol: str
    rol_nombre: str
    permisos: list[str]


class SesionOut(BaseModel):
    access_token: str
    token_type: str
    expira_en: datetime
    usuario: UsuarioOut


class UsuarioDemoOut(BaseModel):
    rol: str
    rol_nombre: str
    nombre: str
    email: str
    password: str


class AuthConfigOut(BaseModel):
    modo: str
    demo: list[UsuarioDemoOut]
