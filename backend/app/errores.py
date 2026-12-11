"""Formato uniforme de errores: {"detail": str, "errors": {campo: mensaje}}."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ErrorNegocio(Exception):
    """Regla de negocio incumplida (catálogo inexistente, duplicado, etc.)."""

    def __init__(self, detail: str, errors: dict[str, str] | None = None, status_code: int = 422):
        super().__init__(detail)
        self.detail = detail
        self.errors = errors or {}
        self.status_code = status_code


class NoEncontrado(ErrorNegocio):
    def __init__(self, detail: str):
        super().__init__(detail, status_code=404)


def _mensaje(err: dict) -> str:
    tipo = err.get("type", "")
    ctx = err.get("ctx") or {}
    if tipo == "missing":
        return "Este campo es obligatorio."
    if tipo == "string_too_short":
        return f"Debe tener al menos {ctx.get('min_length')} caracteres."
    if tipo == "string_too_long":
        return f"Debe tener máximo {ctx.get('max_length')} caracteres."
    if tipo in ("int_type", "int_parsing", "int_from_float"):
        return "Debe ser un número entero."
    if tipo == "greater_than_equal":
        return f"Debe ser mayor o igual a {ctx.get('ge')}."
    if tipo == "greater_than":
        return "Seleccione una opción válida." if ctx.get("gt") == 0 else f"Debe ser mayor que {ctx.get('gt')}."
    if tipo == "less_than_equal":
        return f"Debe ser menor o igual a {ctx.get('le')}."
    if tipo.startswith("date") or tipo.startswith("datetime"):
        return "Fecha inválida. Use el formato AAAA-MM-DD."
    if tipo == "string_type":
        return "Debe ser un texto."
    if tipo == "too_long":
        return f"Máximo {ctx.get('max_length')} elementos."
    msg = str(err.get("msg", "Valor inválido."))
    return msg.removeprefix("Value error, ")


def _campo(loc: tuple) -> str:
    partes = [str(p) for p in loc if p not in ("body", "query", "path")]
    return ".".join(partes) or "__all__"


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError):
        errores: dict[str, str] = {}
        for err in exc.errors():
            errores.setdefault(_campo(tuple(err.get("loc", ()))), _mensaje(err))
        return JSONResponse(
            status_code=422,
            content={"detail": "Hay datos inválidos. Revise los campos marcados.", "errors": errores},
        )

    @app.exception_handler(ErrorNegocio)
    async def _negocio(_: Request, exc: ErrorNegocio):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "errors": exc.errors})
