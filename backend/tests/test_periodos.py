from datetime import date

import pytest

from app.periodos import rango_trimestre, trimestre_anterior, trimestre_de


@pytest.mark.parametrize(
    ("mes", "esperado"),
    [(1, 1), (2, 1), (3, 1), (4, 2), (5, 2), (6, 2), (7, 3), (8, 3), (9, 3), (10, 4), (11, 4), (12, 4)],
)
def test_trimestre_de_cada_mes(mes, esperado):
    assert trimestre_de(date(2026, mes, 15)) == esperado


def test_rango_trimestre():
    assert rango_trimestre(2026, 1) == (date(2026, 1, 1), date(2026, 3, 31))
    assert rango_trimestre(2024, 1) == (date(2024, 1, 1), date(2024, 3, 31))
    assert rango_trimestre(2026, 2) == (date(2026, 4, 1), date(2026, 6, 30))
    assert rango_trimestre(2026, 4) == (date(2026, 10, 1), date(2026, 12, 31))


def test_trimestre_anterior_cruza_anio():
    assert trimestre_anterior(2026, 1) == (2025, 4)
    assert trimestre_anterior(2026, 3) == (2026, 2)
