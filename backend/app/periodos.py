"""Reglas de periodo: trimestres calendario.

Q1 = enero-marzo, Q2 = abril-junio, Q3 = julio-septiembre, Q4 = octubre-diciembre.
"""

from datetime import date, timedelta

NOMBRES_TRIMESTRE = {
    1: "Q1 (enero - marzo)",
    2: "Q2 (abril - junio)",
    3: "Q3 (julio - septiembre)",
    4: "Q4 (octubre - diciembre)",
}


def trimestre_de(fecha: date) -> int:
    """Devuelve el trimestre calendario (1-4) de una fecha."""
    return (fecha.month - 1) // 3 + 1


def rango_trimestre(anio: int, trimestre: int) -> tuple[date, date]:
    """Primer y último día de un trimestre."""
    if trimestre not in (1, 2, 3, 4):
        raise ValueError("El trimestre debe estar entre 1 y 4")
    mes_inicio = (trimestre - 1) * 3 + 1
    inicio = date(anio, mes_inicio, 1)
    fin = date(anio, 12, 31) if trimestre == 4 else date(anio, mes_inicio + 3, 1) - timedelta(days=1)
    return inicio, fin


def etiqueta(anio: int, trimestre: int) -> str:
    return f"{anio}-Q{trimestre}"


def trimestre_anterior(anio: int, trimestre: int) -> tuple[int, int]:
    return (anio, trimestre - 1) if trimestre > 1 else (anio - 1, 4)
