"""Datos semilla: catálogos, metas, 44 actividades de ejemplo (2025-Q1 a 2026-Q4) y usuarios demo.

Uso manual:
    python -m app.seed            # siembra solo si la base está vacía
    python -m app.seed --reset    # borra todo y vuelve a sembrar
    python -m app.seed --sql      # imprime los mismos datos como SQL (genera sql/seed.sql para Supabase)
"""

import sys
import uuid
from datetime import date
from functools import lru_cache

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
    Actividad,
    Cobertura,
    Coordinacion,
    CredencialLocal,
    Dimension,
    Meta,
    Perfil,
    ProgramaFormacion,
    TipoActividad,
)
from .periodos import trimestre_de

# Usuarios de demostración, uno por rol. La contraseña es DEMO_PASSWORD (config.py).
# En modo local se crean con la semilla; en Supabase los crea ci/deploy-supabase.sh.
USUARIOS_DEMO = [
    {"rol": "profesional", "nombre": "Laura Gómez", "email": "profesional.demo@example.com"},
    {"rol": "coordinador", "nombre": "Andrés Rojas", "email": "coordinador.demo@example.com"},
    {"rol": "directivo", "nombre": "Marta Herrera", "email": "directivo.demo@example.com"},
]

DIMENSIONES = [
    ("Salud", "Promoción de la salud física y mental, prevención de riesgos y autocuidado."),
    ("Cultura", "Expresiones artísticas y culturales, identidad e interculturalidad."),
    ("Deporte y Recreación", "Actividad física, deporte formativo y recreativo, uso del tiempo libre."),
    ("Liderazgo y Responsabilidad Social", "Formación de líderes, representación de aprendices, voluntariado y ambiente."),
    ("Permanencia y Apoyo Socioeconómico", "Apoyos de sostenimiento, alimentación y transporte; estrategias contra la deserción."),
]

TIPOS = ["Taller", "Charla", "Evento Masivo", "Atención Individual", "Torneo", "Jornada"]

# coordinación -> [(código interno, nombre del programa, nivel)]
COORDINACIONES = {
    "Coordinación Académica de Teleinformática": [
        ("ADSO", "Análisis y Desarrollo de Software", "Tecnólogo"),
        ("RED", "Gestión de Redes de Datos", "Tecnólogo"),
        ("PROG", "Programación de Software", "Técnico"),
    ],
    "Coordinación Académica de Industria": [
        ("MEI", "Mantenimiento Electromecánico Industrial", "Tecnólogo"),
        ("SOLD", "Soldadura de Productos Metálicos en Platina", "Técnico"),
        ("MECA", "Mecanizado de Productos Metalmecánicos", "Técnico"),
    ],
    "Coordinación Académica de Comercio y Servicios": [
        ("CONT", "Contabilización de Operaciones Comerciales y Financieras", "Técnico"),
        ("ASIS", "Asistencia Administrativa", "Técnico"),
        ("LOG", "Gestión Logística", "Tecnólogo"),
    ],
    "Coordinación Académica de Salud": [
        ("ENF", "Enfermería", "Técnico"),
        ("AIPI", "Atención Integral a la Primera Infancia", "Técnico"),
        ("FARM", "Servicios Farmacéuticos", "Técnico"),
    ],
    "Coordinación Académica Agropecuaria": [
        ("AGRO", "Producción Agropecuaria", "Técnico"),
        ("RNAT", "Gestión de Recursos Naturales", "Tecnólogo"),
        ("EMEN", "Producción de Especies Menores", "Técnico"),
    ],
}

SAL, CUL, DEP, LID, PER = DIMENSIONES[0][0], DIMENSIONES[1][0], DIMENSIONES[2][0], DIMENSIONES[3][0], DIMENSIONES[4][0]

# (fecha, nombre, objetivo, dimensión, tipo, responsable, lugar, [(programa, aprendices, fichas)])
ACTIVIDADES = [
    # ---------------- 2025 Q1
    ("2025-02-12", "Inducción a Bienestar al Aprendiz 2025-1",
     "Dar a conocer a los aprendices nuevos los servicios, apoyos y canales de atención de Bienestar al Aprendiz.",
     PER, "Charla", "Equipo de Bienestar", "Auditorio principal",
     [("ADSO", 62, 2), ("CONT", 48, 2), ("MEI", 35, 1), ("AGRO", 30, 1)]),
    ("2025-02-26", "Jornada de tamizaje en salud visual y nutricional",
     "Detectar de forma temprana alteraciones visuales y nutricionales para orientar a los aprendices a su EPS.",
     SAL, "Jornada", "Enfermería", "Consultorio de Bienestar",
     [("ENF", 40, 2), ("SOLD", 25, 1), ("LOG", 28, 1)]),
    ("2025-03-07", "Torneo relámpago de microfútbol",
     "Promover la integración entre fichas y el uso adecuado del tiempo libre mediante la práctica deportiva.",
     DEP, "Torneo", "Instructor de deportes", "Cancha múltiple",
     [("MEI", 44, 3), ("ADSO", 36, 2), ("MECA", 20, 1)]),
    ("2025-03-19", "Taller de manejo del estrés y la ansiedad",
     "Brindar herramientas prácticas de regulación emocional para afrontar la carga académica.",
     SAL, "Taller", "Psicología", "Aula 204",
     [("RED", 22, 1), ("ASIS", 25, 1)]),
    ("2025-03-27", "Socialización de la convocatoria de apoyos de sostenimiento",
     "Informar requisitos, fechas y procedimiento de postulación a los apoyos de sostenimiento.",
     PER, "Charla", "Trabajo Social", "Auditorio principal",
     [("ADSO", 30, 2), ("CONT", 26, 2), ("AGRO", 24, 2), ("ENF", 20, 1)]),
    # ---------------- 2025 Q2
    ("2025-04-10", "Encuentro de líderes y voceros de ficha",
     "Fortalecer las competencias de liderazgo y comunicación de los voceros elegidos en cada ficha.",
     LID, "Taller", "Equipo de Bienestar", "Biblioteca",
     [("ADSO", 12, 6), ("MEI", 8, 4), ("CONT", 10, 5), ("AIPI", 6, 3), ("AGRO", 5, 3)]),
    ("2025-04-23", "Tertulia literaria por el Día del Idioma",
     "Fomentar el hábito de la lectura y la expresión oral a través de la lectura en voz alta y el diálogo.",
     CUL, "Evento Masivo", "Instructor de cultura", "Biblioteca",
     [("ASIS", 45, 2), ("AIPI", 38, 2), ("PROG", 30, 1)]),
    ("2025-05-15", "Taller de primeros auxilios básicos",
     "Capacitar a los aprendices de ambientes de alto riesgo en la atención inicial de emergencias.",
     SAL, "Taller", "Enfermería", "Taller de soldadura",
     [("SOLD", 24, 1), ("MECA", 22, 1), ("EMEN", 18, 1)]),
    ("2025-05-28", "Juegos interfichas de voleibol mixto",
     "Promover la actividad física y la convivencia entre aprendices de distintas coordinaciones.",
     DEP, "Torneo", "Instructor de deportes", "Coliseo",
     [("LOG", 30, 2), ("FARM", 26, 2), ("RED", 20, 1), ("AGRO", 22, 2)]),
    ("2025-06-05", "Siembra de árboles por el Día del Medio Ambiente",
     "Sensibilizar sobre el cuidado del ambiente mediante la reforestación de zonas del centro.",
     LID, "Jornada", "Equipo de Bienestar", "Sede agropecuaria",
     [("RNAT", 34, 2), ("AGRO", 28, 1), ("EMEN", 16, 1)]),
    ("2025-06-18", "Asesoría psicosocial individual (consolidado Q2 2025)",
     "Acompañar casos individuales de riesgo de deserción por factores emocionales o familiares.",
     PER, "Atención Individual", "Psicología", "Consultorio de Bienestar",
     [("ADSO", 9, 7), ("MEI", 6, 5), ("CONT", 8, 6), ("ENF", 5, 4), ("AGRO", 4, 3)]),
    # ---------------- 2025 Q3
    ("2025-07-16", "Festival de música y talentos SENA",
     "Visibilizar el talento artístico de los aprendices y fortalecer el sentido de pertenencia institucional.",
     CUL, "Evento Masivo", "Instructor de cultura", "Plazoleta central",
     [("ADSO", 70, 3), ("MEI", 52, 3), ("CONT", 60, 3), ("AIPI", 44, 2), ("AGRO", 38, 2)]),
    ("2025-07-30", "Charla de prevención del consumo de sustancias psicoactivas",
     "Informar sobre los riesgos del consumo de sustancias psicoactivas y las rutas de atención disponibles.",
     SAL, "Charla", "Psicología", "Auditorio principal",
     [("SOLD", 32, 2), ("MECA", 30, 2), ("LOG", 34, 2)]),
    ("2025-08-13", "Inducción a Bienestar al Aprendiz 2025-2",
     "Dar a conocer a los aprendices nuevos los servicios, apoyos y canales de atención de Bienestar al Aprendiz.",
     PER, "Charla", "Equipo de Bienestar", "Auditorio principal",
     [("PROG", 40, 2), ("ASIS", 42, 2), ("FARM", 36, 2), ("RNAT", 25, 1)]),
    ("2025-08-27", "Taller de liderazgo y trabajo en equipo",
     "Desarrollar habilidades de liderazgo colaborativo para la ejecución de proyectos formativos.",
     LID, "Taller", "Psicología", "Aula 204",
     [("RED", 18, 1), ("CONT", 20, 1)]),
    ("2025-09-10", "Torneo de ajedrez institucional",
     "Estimular el pensamiento estratégico y la sana competencia entre aprendices.",
     DEP, "Torneo", "Instructor de deportes", "Biblioteca",
     [("ADSO", 16, 5), ("PROG", 10, 3), ("MEI", 8, 3), ("EMEN", 4, 2)]),
    ("2025-09-24", "Jornada de donación de sangre",
     "Promover la donación voluntaria de sangre como acto de responsabilidad social y cuidado de la salud.",
     SAL, "Jornada", "Enfermería", "Plazoleta central",
     [("MEI", 26, 4), ("ENF", 30, 3), ("CONT", 18, 3), ("AGRO", 12, 2)]),
    # ---------------- 2025 Q4
    ("2025-10-08", "Conversatorio por la Semana de la Salud Mental",
     "Reducir el estigma asociado a la salud mental y divulgar las rutas de atención psicológica.",
     SAL, "Charla", "Psicología", "Auditorio principal",
     [("ADSO", 48, 2), ("ASIS", 40, 2), ("AIPI", 35, 2)]),
    ("2025-10-22", "Muestra cultural de danzas folclóricas",
     "Reconocer la diversidad cultural de las regiones de Colombia a través de la danza.",
     CUL, "Evento Masivo", "Instructor de cultura", "Coliseo",
     [("AIPI", 36, 2), ("FARM", 30, 2), ("AGRO", 40, 2), ("LOG", 28, 1)]),
    ("2025-11-06", "Taller de educación financiera para aprendices",
     "Fortalecer la administración del apoyo de sostenimiento y la planeación del presupuesto personal.",
     PER, "Taller", "Trabajo Social", "Aula 101",
     [("CONT", 26, 1), ("LOG", 24, 1), ("ASIS", 20, 1)]),
    ("2025-11-19", "Olimpiadas recreativas de fin de año",
     "Integrar a la comunidad de aprendices mediante actividades recreativas y deportivas por equipos.",
     DEP, "Evento Masivo", "Instructor de deportes", "Cancha múltiple",
     [("ADSO", 55, 3), ("MEI", 48, 3), ("CONT", 50, 3), ("ENF", 42, 2), ("AGRO", 45, 2)]),
    ("2025-12-03", "Campaña de recolección de juguetes navideños",
     "Fomentar la solidaridad de los aprendices con niños de comunidades vulnerables del municipio.",
     LID, "Jornada", "Equipo de Bienestar", "Plazoleta central",
     [("ASIS", 22, 2), ("AIPI", 30, 2), ("PROG", 15, 1)]),
    # ---------------- 2026 Q1
    ("2026-02-04", "Inducción a Bienestar al Aprendiz 2026-1",
     "Dar a conocer a los aprendices nuevos los servicios, apoyos y canales de atención de Bienestar al Aprendiz.",
     PER, "Charla", "Equipo de Bienestar", "Auditorio principal",
     [("ADSO", 68, 3), ("MEI", 40, 2), ("CONT", 52, 2), ("ENF", 38, 2), ("AGRO", 34, 2)]),
    ("2026-02-18", "Jornada de salud sexual y reproductiva",
     "Promover la toma de decisiones informadas sobre salud sexual y el acceso a métodos de planificación.",
     SAL, "Jornada", "Enfermería", "Consultorio de Bienestar",
     [("ENF", 44, 2), ("AIPI", 36, 2), ("LOG", 30, 1), ("SOLD", 24, 1)]),
    ("2026-03-04", "Taller de prevención de violencias basadas en género",
     "Identificar situaciones de violencia basada en género y socializar la ruta institucional de atención.",
     SAL, "Taller", "Psicología", "Aula 204",
     [("ASIS", 28, 1), ("FARM", 25, 1), ("PROG", 22, 1)]),
    ("2026-03-18", "Torneo de baloncesto 3x3",
     "Promover hábitos de vida activa y la integración entre aprendices de jornada diurna.",
     DEP, "Torneo", "Instructor de deportes", "Coliseo",
     [("ADSO", 30, 4), ("RED", 24, 3), ("MEI", 20, 2)]),
    ("2026-03-25", "Asesoría individual en apoyos socioeconómicos (consolidado Q1 2026)",
     "Orientar a los aprendices en condición de vulnerabilidad sobre los apoyos disponibles.",
     PER, "Atención Individual", "Trabajo Social", "Consultorio de Bienestar",
     [("CONT", 11, 8), ("ADSO", 9, 7), ("AGRO", 7, 5), ("ENF", 6, 4)]),
    # ---------------- 2026 Q2
    ("2026-04-15", "Elección de representantes de aprendices",
     "Garantizar la participación democrática de los aprendices en la elección de sus representantes.",
     LID, "Evento Masivo", "Equipo de Bienestar", "Plazoleta central",
     [("ADSO", 80, 4), ("MEI", 60, 3), ("CONT", 70, 3), ("ENF", 50, 3), ("AGRO", 45, 2)]),
    ("2026-04-29", "Taller de teatro y expresión corporal",
     "Desarrollar habilidades comunicativas y de expresión a través de técnicas teatrales.",
     CUL, "Taller", "Instructor de cultura", "Auditorio principal",
     [("AIPI", 20, 1), ("ASIS", 18, 1)]),
    ("2026-05-13", "Charla sobre hábitos de vida saludable",
     "Promover la alimentación balanceada, el descanso y la actividad física en la rutina diaria.",
     SAL, "Charla", "Enfermería", "Aula 101",
     [("MECA", 30, 2), ("SOLD", 28, 2), ("EMEN", 20, 1)]),
    ("2026-05-27", "Copa Bienestar de fútbol sala",
     "Fomentar la sana competencia, el juego limpio y la integración entre coordinaciones.",
     DEP, "Torneo", "Instructor de deportes", "Coliseo",
     [("MEI", 50, 4), ("ADSO", 42, 3), ("LOG", 36, 3), ("AGRO", 30, 2), ("RNAT", 18, 1)]),
    ("2026-06-10", "Feria de emprendimiento social",
     "Visibilizar proyectos de emprendimiento con impacto social desarrollados por aprendices.",
     LID, "Evento Masivo", "Equipo de Bienestar", "Plazoleta central",
     [("CONT", 40, 2), ("LOG", 35, 2), ("AGRO", 30, 2), ("RNAT", 22, 1)]),
    # ---------------- 2026 Q3
    ("2026-07-15", "Inducción a Bienestar al Aprendiz 2026-2",
     "Dar a conocer a los aprendices nuevos los servicios, apoyos y canales de atención de Bienestar al Aprendiz.",
     PER, "Charla", "Equipo de Bienestar", "Auditorio principal",
     [("PROG", 46, 2), ("ASIS", 44, 2), ("FARM", 40, 2), ("EMEN", 28, 1), ("SOLD", 30, 1)]),
    ("2026-07-29", "Concurso de fotografía \"Mi SENA\"",
     "Estimular la creatividad y el sentido de pertenencia mediante la fotografía de la vida institucional.",
     CUL, "Evento Masivo", "Instructor de cultura", "Biblioteca",
     [("ADSO", 25, 3), ("RED", 18, 2), ("AIPI", 22, 2)]),
    ("2026-08-12", "Taller de pausas activas y ergonomía",
     "Prevenir lesiones osteomusculares en aprendices que trabajan largas jornadas frente al computador.",
     SAL, "Taller", "Instructor de deportes", "Aula 305",
     [("RED", 26, 1), ("PROG", 24, 1), ("ASIS", 22, 1)]),
    ("2026-08-26", "Ciclopaseo institucional",
     "Promover la movilidad sostenible y la actividad física recreativa en la comunidad educativa.",
     DEP, "Evento Masivo", "Instructor de deportes", "Recorrido municipal",
     [("ADSO", 40, 3), ("MEI", 35, 3), ("AGRO", 30, 2), ("CONT", 28, 2)]),
    ("2026-09-09", "Voluntariado ambiental: limpieza de la quebrada",
     "Fortalecer la responsabilidad social y ambiental mediante la recuperación de una fuente hídrica.",
     LID, "Jornada", "Equipo de Bienestar", "Quebrada La Honda",
     [("RNAT", 30, 2), ("AGRO", 26, 2), ("EMEN", 14, 1)]),
    ("2026-09-23", "Taller de orientación vocacional y proyecto de vida",
     "Acompañar a los aprendices en la construcción de su proyecto de vida y su ruta formativa.",
     PER, "Taller", "Psicología", "Aula 204",
     [("AIPI", 24, 1), ("ENF", 22, 1), ("LOG", 20, 1)]),
    # ---------------- 2026 Q4
    ("2026-10-07", "Conversatorio Semana de la Salud Mental 2026",
     "Reducir el estigma asociado a la salud mental y divulgar las rutas de atención psicológica.",
     SAL, "Charla", "Psicología", "Auditorio principal",
     [("ADSO", 52, 3), ("CONT", 44, 2), ("ENF", 40, 2), ("MEI", 36, 2)]),
    ("2026-10-21", "Festival gastronómico y cultural de las regiones",
     "Reconocer la diversidad cultural del país a través de su gastronomía y tradiciones.",
     CUL, "Evento Masivo", "Instructor de cultura", "Plazoleta central",
     [("AGRO", 50, 3), ("AIPI", 42, 2), ("LOG", 38, 2), ("FARM", 34, 2)]),
    ("2026-11-04", "Torneo de tenis de mesa",
     "Promover la práctica deportiva y la concentración en espacios de descanso.",
     DEP, "Torneo", "Instructor de deportes", "Bienestar - sala de juegos",
     [("PROG", 14, 4), ("RED", 12, 3), ("MECA", 10, 3)]),
    ("2026-11-18", "Entrega de apoyos de alimentación y transporte",
     "Reducir el riesgo de deserción por causas económicas mediante la entrega de apoyos focalizados.",
     PER, "Jornada", "Trabajo Social", "Oficina de Bienestar",
     [("ADSO", 35, 5), ("CONT", 30, 4), ("AGRO", 28, 4), ("ENF", 25, 3), ("MEI", 22, 3)]),
    ("2026-12-02", "Novena navideña institucional",
     "Fortalecer la integración de la comunidad educativa a través de las tradiciones decembrinas.",
     CUL, "Evento Masivo", "Instructor de cultura", "Plazoleta central",
     [("ADSO", 60, 3), ("MEI", 45, 2), ("ASIS", 40, 2), ("AIPI", 38, 2)]),
    # Actividad sin cobertura registrada (paso complementario pendiente — HU-02).
    ("2026-12-09", "Taller de hábitos de estudio para prevenir la deserción",
     "Brindar técnicas de organización del tiempo y estudio a aprendices con bajo rendimiento académico.",
     PER, "Taller", "Psicología", "Aula 204",
     []),
]

# Metas trimestrales por dimensión: (actividades, aprendices)
METAS = {
    SAL: (2, 150),
    CUL: (1, 120),
    DEP: (1, 120),
    LID: (1, 80),
    PER: (2, 160),
}


def base_vacia(db: Session) -> bool:
    return db.scalar(select(Dimension.id).limit(1)) is None


def sembrar(db: Session) -> None:
    dims = {n: Dimension(nombre=n, descripcion=d) for n, d in DIMENSIONES}
    tipos = {n: TipoActividad(nombre=n) for n in TIPOS}
    db.add_all([*dims.values(), *tipos.values()])

    programas: dict[str, ProgramaFormacion] = {}
    for nombre_coord, progs in COORDINACIONES.items():
        coord = Coordinacion(nombre=nombre_coord)
        db.add(coord)
        for codigo, nombre, nivel in progs:
            programas[codigo] = ProgramaFormacion(nombre=nombre, nivel=nivel, coordinacion=coord)
            db.add(programas[codigo])
    db.flush()

    hoy = date.today()
    for fecha_txt, nombre, objetivo, dim, tipo, responsable, lugar, cobertura in ACTIVIDADES:
        fecha = date.fromisoformat(fecha_txt)
        if fecha > hoy:  # nunca se siembran actividades futuras
            continue
        act = Actividad(
            nombre=nombre,
            objetivo=objetivo,
            dimension=dims[dim],
            tipo_actividad=tipos[tipo],
            fecha=fecha,
            anio=fecha.year,
            trimestre=trimestre_de(fecha),
            responsable=responsable,
            lugar=lugar,
        )
        for codigo, aprendices, fichas in cobertura:
            prog = programas[codigo]
            act.coberturas.append(
                Cobertura(coordinacion_id=prog.coordinacion_id, programa=prog, aprendices=aprendices, fichas=fichas)
            )
        db.add(act)

    for anio in (2025, 2026):
        for trimestre in (1, 2, 3, 4):
            for dim, (m_act, m_apr) in METAS.items():
                db.add(Meta(anio=anio, trimestre=trimestre, dimension=dims[dim],
                            meta_actividades=m_act, meta_aprendices=m_apr))
    db.commit()


@lru_cache
def _hash_demo(password: str) -> str:
    # Un solo cálculo por proceso: la contraseña demo es pública y scrypt es costoso a propósito.
    from .auth import hash_password

    return hash_password(password)


def sembrar_usuarios_demo(db: Session, password: str) -> int:
    """Crea (o actualiza la contraseña de) los usuarios demo del modo local. Devuelve cuántos creó."""
    from .auth import verificar_password

    hash_demo = _hash_demo(password)
    creados = 0
    for u in USUARIOS_DEMO:
        perfil = db.scalar(select(Perfil).where(func.lower(Perfil.email) == u["email"]))
        if perfil is None:
            perfil = Perfil(id=str(uuid.uuid4()), email=u["email"], nombre=u["nombre"], role=u["rol"])
            db.add(perfil)
            db.flush()
            creados += 1
        cred = db.get(CredencialLocal, perfil.id)
        if cred is None:
            db.add(CredencialLocal(perfil_id=perfil.id, password_hash=hash_demo))
        elif cred.password_hash != hash_demo and not verificar_password(password, cred.password_hash):
            cred.password_hash = hash_demo
    db.commit()
    return creados


def _q(v: str | None) -> str:
    return "null" if v is None else "'" + v.replace("'", "''") + "'"


def generar_sql() -> str:
    """Los mismos datos semilla en SQL idempotente para el SQL Editor de Supabase (sql/seed.sql)."""
    l: list[str] = [
        "-- =====================================================================",
        "-- Datos semilla - Bienestar al Aprendiz (RETO D)",
        "-- GENERADO con `python -m app.seed --sql` desde backend/app/seed.py: no lo edite a mano.",
        "-- Idempotente: puede ejecutarse varias veces sin duplicar registros.",
        "-- Los usuarios demo NO se crean aquí: los crea ci/deploy-supabase.sh con la API de Supabase Auth.",
        "-- =====================================================================",
        "",
        "begin;",
        "",
        "-- Dimensiones de bienestar",
    ]
    for nombre, desc in DIMENSIONES:
        l.append(f"insert into public.dimensiones (nombre, descripcion, activo) values ({_q(nombre)}, {_q(desc)}, true) "
                 "on conflict (nombre) do nothing;")
    l += ["", "-- Tipos de actividad"]
    for nombre in TIPOS:
        l.append(f"insert into public.tipos_actividad (nombre, activo) values ({_q(nombre)}, true) on conflict (nombre) do nothing;")
    l += ["", "-- Coordinaciones académicas y programas de formación"]
    nombres_programa: dict[str, str] = {}
    for coord, progs in COORDINACIONES.items():
        l.append(f"insert into public.coordinaciones (nombre, activo) values ({_q(coord)}, true) on conflict (nombre) do nothing;")
        for codigo, nombre, nivel in progs:
            nombres_programa[codigo] = nombre
            l.append(
                "insert into public.programas_formacion (nombre, nivel, coordinacion_id, activo) "
                f"select {_q(nombre)}, {_q(nivel)}, c.id, true from public.coordinaciones c where c.nombre = {_q(coord)} "
                "on conflict (nombre) do nothing;"
            )
    l += ["", "-- Actividades (solo las que ya ocurrieron) y su población impactada"]
    for fecha_txt, nombre, objetivo, dim, tipo, responsable, lugar, cobertura in ACTIVIDADES:
        fecha = date.fromisoformat(fecha_txt)
        f = f"date '{fecha_txt}'"
        l.append(
            "insert into public.actividades (nombre, objetivo, dimension_id, tipo_actividad_id, fecha, anio, trimestre, "
            "responsable, lugar, creado_en, actualizado_en)\n"
            f"select {_q(nombre)}, {_q(objetivo)}, d.id, t.id, {f}, {fecha.year}, {trimestre_de(fecha)}, "
            f"{_q(responsable)}, {_q(lugar)}, now(), now()\n"
            f"from public.dimensiones d, public.tipos_actividad t where d.nombre = {_q(dim)} and t.nombre = {_q(tipo)} "
            f"and {f} <= current_date\n"
            f"and not exists (select 1 from public.actividades a where lower(a.nombre) = lower({_q(nombre)}) and a.fecha = {f});"
        )
        for codigo, aprendices, fichas in cobertura:
            l.append(
                "insert into public.coberturas (actividad_id, coordinacion_id, programa_id, aprendices, fichas) "
                f"select a.id, p.coordinacion_id, p.id, {aprendices}, {fichas} "
                "from public.actividades a, public.programas_formacion p "
                f"where a.nombre = {_q(nombre)} and a.fecha = {f} and p.nombre = {_q(nombres_programa[codigo])} "
                "on conflict (actividad_id, programa_id) do nothing;"
            )
    l += ["", "-- Metas trimestrales por dimensión"]
    for anio in (2025, 2026):
        for trimestre in (1, 2, 3, 4):
            for dim, (m_act, m_apr) in METAS.items():
                l.append(
                    "insert into public.metas (anio, trimestre, dimension_id, meta_actividades, meta_aprendices) "
                    f"select {anio}, {trimestre}, d.id, {m_act}, {m_apr} from public.dimensiones d where d.nombre = {_q(dim)} "
                    "on conflict (anio, trimestre, dimension_id) do nothing;"
                )
    l += ["", "commit;", ""]
    return "\n".join(l)


def sembrar_si_vacio(db: Session) -> bool:
    if not base_vacia(db):
        return False
    sembrar(db)
    return True


def reiniciar(db: Session) -> None:
    """Elimina todas las tablas (se recrean con inicializar_esquema)."""
    from .database import Base, engine

    db.close()
    Base.metadata.drop_all(bind=engine)


if __name__ == "__main__":  # pragma: no cover
    if "--sql" in sys.argv:
        sys.stdout.write(generar_sql())
        sys.exit(0)

    from .config import get_settings
    from .database import SessionLocal, inicializar_esquema

    inicializar_esquema()
    if "--reset" in sys.argv:
        with SessionLocal() as sesion:
            reiniciar(sesion)
        inicializar_esquema()
    with SessionLocal() as sesion:
        print("Datos semilla cargados." if sembrar_si_vacio(sesion) else "La base ya tenía datos; no se sembró.")
        if get_settings().auth_mode == "local":
            sembrar_usuarios_demo(sesion, get_settings().demo_password)
            print("Usuarios demo listos: " + ", ".join(u["email"] for u in USUARIOS_DEMO))
