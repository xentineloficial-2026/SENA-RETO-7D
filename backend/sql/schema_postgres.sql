-- =====================================================================
-- Esquema PostgreSQL / Supabase - Bienestar al Aprendiz (RETO D)
-- Generado a partir de app/models.py (SQLAlchemy).
--
-- NO es obligatorio ejecutarlo: al iniciar, la API crea las tablas que falten,
-- activa Row Level Security y carga los datos semilla si la base está vacía.
-- Úselo si prefiere crear el esquema desde el SQL Editor de Supabase.
-- =====================================================================

CREATE TABLE coordinaciones (
	id SERIAL NOT NULL,
	nombre VARCHAR(120) NOT NULL,
	activo BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (nombre)
);

CREATE TABLE dimensiones (
	id SERIAL NOT NULL,
	nombre VARCHAR(80) NOT NULL,
	descripcion VARCHAR(255) NOT NULL,
	activo BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (nombre)
);

CREATE TABLE tipos_actividad (
	id SERIAL NOT NULL,
	nombre VARCHAR(80) NOT NULL,
	activo BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (nombre)
);

CREATE TABLE actividades (
	id SERIAL NOT NULL,
	nombre VARCHAR(150) NOT NULL,
	objetivo TEXT NOT NULL,
	dimension_id INTEGER NOT NULL,
	tipo_actividad_id INTEGER NOT NULL,
	fecha DATE NOT NULL,
	anio INTEGER NOT NULL,
	trimestre INTEGER NOT NULL,
	responsable VARCHAR(120),
	lugar VARCHAR(120),
	creado_en TIMESTAMP WITH TIME ZONE NOT NULL,
	actualizado_en TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_actividad_trimestre CHECK (trimestre BETWEEN 1 AND 4),
	FOREIGN KEY(dimension_id) REFERENCES dimensiones (id),
	FOREIGN KEY(tipo_actividad_id) REFERENCES tipos_actividad (id)
);
CREATE INDEX ix_actividades_anio ON actividades (anio);
CREATE INDEX ix_actividades_dimension_id ON actividades (dimension_id);
CREATE INDEX ix_actividades_fecha ON actividades (fecha);
CREATE INDEX ix_actividades_nombre ON actividades (nombre);
CREATE INDEX ix_actividades_trimestre ON actividades (trimestre);

CREATE TABLE metas (
	id SERIAL NOT NULL,
	anio INTEGER NOT NULL,
	trimestre INTEGER NOT NULL,
	dimension_id INTEGER NOT NULL,
	meta_actividades INTEGER NOT NULL,
	meta_aprendices INTEGER NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_meta_periodo_dimension UNIQUE (anio, trimestre, dimension_id),
	CONSTRAINT ck_meta_trimestre CHECK (trimestre BETWEEN 1 AND 4),
	CONSTRAINT ck_meta_positiva CHECK (meta_actividades >= 0 AND meta_aprendices >= 0),
	FOREIGN KEY(dimension_id) REFERENCES dimensiones (id)
);

CREATE TABLE programas_formacion (
	id SERIAL NOT NULL,
	nombre VARCHAR(150) NOT NULL,
	nivel VARCHAR(40) NOT NULL,
	coordinacion_id INTEGER NOT NULL,
	activo BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (nombre),
	FOREIGN KEY(coordinacion_id) REFERENCES coordinaciones (id)
);

CREATE TABLE coberturas (
	id SERIAL NOT NULL,
	actividad_id INTEGER NOT NULL,
	coordinacion_id INTEGER NOT NULL,
	programa_id INTEGER NOT NULL,
	aprendices INTEGER NOT NULL,
	fichas INTEGER NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_cobertura_actividad_programa UNIQUE (actividad_id, programa_id),
	CONSTRAINT ck_cobertura_aprendices CHECK (aprendices >= 0),
	CONSTRAINT ck_cobertura_fichas CHECK (fichas >= 0),
	CONSTRAINT ck_cobertura_fichas_aprendices CHECK (fichas <= aprendices),
	FOREIGN KEY(actividad_id) REFERENCES actividades (id) ON DELETE CASCADE,
	FOREIGN KEY(coordinacion_id) REFERENCES coordinaciones (id),
	FOREIGN KEY(programa_id) REFERENCES programas_formacion (id)
);
CREATE INDEX ix_coberturas_actividad_id ON coberturas (actividad_id);
CREATE INDEX ix_coberturas_coordinacion_id ON coberturas (coordinacion_id);

-- Row Level Security: bloquea el acceso directo por la API REST pública de Supabase
-- (rol anon). El backend se conecta como propietario y no se ve afectado.
ALTER TABLE coordinaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE dimensiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_actividad ENABLE ROW LEVEL SECURITY;
ALTER TABLE actividades ENABLE ROW LEVEL SECURITY;
ALTER TABLE metas ENABLE ROW LEVEL SECURITY;
ALTER TABLE programas_formacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE coberturas ENABLE ROW LEVEL SECURITY;
