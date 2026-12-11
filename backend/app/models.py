"""Modelo de datos (SQLAlchemy 2.0).

Entidades:
    Catálogos: Dimension, TipoActividad, Coordinacion, ProgramaFormacion
    Gestión:   Actividad (HU-01) 1──* Cobertura (HU-02)
    Planeación: Meta (meta trimestral por dimensión, para el indicador de cumplimiento)
    Acceso:    Perfil (tabla `profiles`, con el rol) y CredencialLocal (solo modo de autenticación local)
"""

from datetime import date, datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    Boolean,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


ROLES = ("profesional", "coordinador", "directivo")


class Perfil(Base):
    """Usuario del sistema y su rol.

    En Supabase el `id` es el mismo de `auth.users` (el perfil lo crea un trigger, ver sql/001_esquema.sql).
    En modo local el perfil se crea con la semilla y su contraseña vive en `CredencialLocal`.
    """

    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    nombre: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20))
    activo: Mapped[bool] = mapped_column(Boolean, default=True)
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_ahora)

    __table_args__ = (
        CheckConstraint("role IN ('profesional', 'coordinador', 'directivo')", name="ck_profiles_role"),
    )


class CredencialLocal(Base):
    """Contraseña (hash scrypt) de un perfil para el modo de autenticación local."""

    __tablename__ = "credenciales_locales"

    perfil_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    password_hash: Mapped[str] = mapped_column(String(255))


class Dimension(Base):
    __tablename__ = "dimensiones"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80), unique=True)
    descripcion: Mapped[str] = mapped_column(String(255), default="")
    activo: Mapped[bool] = mapped_column(Boolean, default=True)


class TipoActividad(Base):
    __tablename__ = "tipos_actividad"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80), unique=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True)


class Coordinacion(Base):
    __tablename__ = "coordinaciones"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120), unique=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True)

    programas: Mapped[list["ProgramaFormacion"]] = relationship(back_populates="coordinacion")


class ProgramaFormacion(Base):
    __tablename__ = "programas_formacion"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(150), unique=True)
    nivel: Mapped[str] = mapped_column(String(40))
    coordinacion_id: Mapped[int] = mapped_column(ForeignKey("coordinaciones.id"))
    activo: Mapped[bool] = mapped_column(Boolean, default=True)

    coordinacion: Mapped[Coordinacion] = relationship(back_populates="programas")


class Actividad(Base):
    __tablename__ = "actividades"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(150), index=True)
    objetivo: Mapped[str] = mapped_column(Text)
    dimension_id: Mapped[int] = mapped_column(ForeignKey("dimensiones.id"), index=True)
    tipo_actividad_id: Mapped[int] = mapped_column(ForeignKey("tipos_actividad.id"))
    fecha: Mapped[date] = mapped_column(Date, index=True)
    # Derivados automáticamente de la fecha (no los envía el cliente).
    anio: Mapped[int] = mapped_column(Integer, index=True)
    trimestre: Mapped[int] = mapped_column(Integer, index=True)
    responsable: Mapped[str | None] = mapped_column(String(120), nullable=True)
    lugar: Mapped[str | None] = mapped_column(String(120), nullable=True)
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_ahora)
    actualizado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_ahora, onupdate=_ahora)
    # Quién registró la actividad (NULL en registros históricos importados con la semilla).
    creado_por: Mapped[str | None] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )

    dimension: Mapped[Dimension] = relationship(lazy="joined")
    tipo_actividad: Mapped[TipoActividad] = relationship(lazy="joined")
    autor: Mapped[Perfil | None] = relationship(lazy="joined")
    coberturas: Mapped[list["Cobertura"]] = relationship(
        back_populates="actividad",
        cascade="all, delete-orphan",
        order_by="Cobertura.id",
        lazy="selectin",
    )

    __table_args__ = (CheckConstraint("trimestre BETWEEN 1 AND 4", name="ck_actividad_trimestre"),)


class Cobertura(Base):
    """Población impactada por una actividad en un programa de formación."""

    __tablename__ = "coberturas"

    id: Mapped[int] = mapped_column(primary_key=True)
    actividad_id: Mapped[int] = mapped_column(ForeignKey("actividades.id", ondelete="CASCADE"), index=True)
    coordinacion_id: Mapped[int] = mapped_column(ForeignKey("coordinaciones.id"), index=True)
    programa_id: Mapped[int] = mapped_column(ForeignKey("programas_formacion.id"))
    aprendices: Mapped[int] = mapped_column(Integer)
    fichas: Mapped[int] = mapped_column(Integer)

    actividad: Mapped[Actividad] = relationship(back_populates="coberturas")
    coordinacion: Mapped[Coordinacion] = relationship(lazy="joined")
    programa: Mapped[ProgramaFormacion] = relationship(lazy="joined")

    __table_args__ = (
        UniqueConstraint("actividad_id", "programa_id", name="uq_cobertura_actividad_programa"),
        CheckConstraint("aprendices >= 0", name="ck_cobertura_aprendices"),
        CheckConstraint("fichas >= 0", name="ck_cobertura_fichas"),
        CheckConstraint("fichas <= aprendices", name="ck_cobertura_fichas_aprendices"),
    )


class Meta(Base):
    """Meta trimestral por dimensión (insumo del indicador de cumplimiento)."""

    __tablename__ = "metas"

    id: Mapped[int] = mapped_column(primary_key=True)
    anio: Mapped[int] = mapped_column(Integer)
    trimestre: Mapped[int] = mapped_column(Integer)
    dimension_id: Mapped[int] = mapped_column(ForeignKey("dimensiones.id"))
    meta_actividades: Mapped[int] = mapped_column(Integer, default=0)
    meta_aprendices: Mapped[int] = mapped_column(Integer, default=0)

    dimension: Mapped[Dimension] = relationship(lazy="joined")

    __table_args__ = (
        UniqueConstraint("anio", "trimestre", "dimension_id", name="uq_meta_periodo_dimension"),
        CheckConstraint("trimestre BETWEEN 1 AND 4", name="ck_meta_trimestre"),
        CheckConstraint("meta_actividades >= 0 AND meta_aprendices >= 0", name="ck_meta_positiva"),
    )
