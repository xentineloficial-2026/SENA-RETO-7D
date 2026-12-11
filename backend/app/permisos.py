"""Matriz de permisos por rol (RBAC).

Es la única fuente de verdad: la API la aplica en cada endpoint y la envía al frontend en
`GET /api/auth/me` para mostrar solo las vistas y acciones permitidas.
"""

PERMISOS_POR_ROL: dict[str, frozenset[str]] = {
    # Registro de actividades (HU-01) y cobertura (HU-02) + consulta del histórico.
    "profesional": frozenset({
        "actividades.ver",
        "actividades.crear",
        "actividades.editar_propias",
    }),
    # Dashboard (HU-05), informes y exportación (HU-03), supervisión de actividades y configuración.
    "coordinador": frozenset({
        "actividades.ver",
        "actividades.crear",
        "actividades.editar_propias",
        "actividades.editar_todas",
        "dashboard.ver",
        "indicadores.ver",
        "informes.ver",
        "informes.exportar",
        "configuracion.editar",
    }),
    # Vista ejecutiva: indicadores (HU-04) y reportes consolidados en modo lectura.
    "directivo": frozenset({
        "dashboard.ver",
        "indicadores.ver",
        "informes.ver",
        "informes.exportar",
    }),
}

NOMBRES_ROL = {
    "profesional": "Profesional de Bienestar",
    "coordinador": "Coordinador de Bienestar",
    "directivo": "Directivo",
}


def permisos_de(rol: str) -> frozenset[str]:
    return PERMISOS_POR_ROL.get(rol, frozenset())


def tiene(rol: str, permiso: str) -> bool:
    return permiso in permisos_de(rol)
