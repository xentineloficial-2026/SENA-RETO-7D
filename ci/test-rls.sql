-- =====================================================================
-- ci/test-rls.sql · Pruebas de las políticas RLS por rol (sql/002_rls.sql)
--
-- Se ejecuta con psql -v ON_ERROR_STOP=1 sobre una base con ci/supabase-shim.sql, sql/00*.sql y
-- sql/seed.sql. Cada verificación lanza una excepción "FALLO: ..." si la regla no se cumple.
-- Todo ocurre en una transacción que se revierte al final: la base queda como estaba.
-- =====================================================================
\set QUIET on
begin;

-- Usuarios de prueba (como lo haría la API de administración de Supabase Auth).
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', 'prof.a@prueba.test', '{"role":"profesional"}', '{"nombre":"Profesional A"}'),
  ('00000000-0000-4000-8000-000000000002', 'prof.b@prueba.test', '{"role":"profesional"}', '{"nombre":"Profesional B"}'),
  ('00000000-0000-4000-8000-000000000003', 'coord@prueba.test',  '{"role":"coordinador"}', '{"nombre":"Coordinador"}'),
  ('00000000-0000-4000-8000-000000000004', 'dir@prueba.test',    '{"role":"directivo"}',   '{"nombre":"Directivo"}'),
  ('00000000-0000-4000-8000-000000000005', 'sinrol@prueba.test', '{}',                     '{}'),
  -- Un rol en user_metadata (editable por el propio usuario) NO debe otorgar acceso.
  ('00000000-0000-4000-8000-000000000006', 'truco@prueba.test',  '{}',                     '{"role":"coordinador"}'),
  ('00000000-0000-4000-8000-000000000007', 'inventado@prueba.test', '{"role":"superadmin"}', '{}');

do $$
begin
  if (select count(*) from public.profiles where email like '%@prueba.test') <> 4 then
    raise exception 'FALLO: el trigger debe crear perfil solo para los 4 usuarios con rol válido en app_metadata';
  end if;
  if (select nombre from public.profiles where id = '00000000-0000-4000-8000-000000000001') <> 'Profesional A' then
    raise exception 'FALLO: el perfil debe tomar el nombre de user_metadata';
  end if;
end;
$$;

-- Cambiar el rol en app_metadata actualiza el perfil.
update auth.users set raw_app_meta_data = '{"role":"directivo"}' where id = '00000000-0000-4000-8000-000000000004';
do $$
begin
  if (select role from public.profiles where id = '00000000-0000-4000-8000-000000000004') <> 'directivo' then
    raise exception 'FALLO: el perfil debe seguir el rol de app_metadata';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- anon: sin acceso
-- ---------------------------------------------------------------------
set local role anon;
do $$
begin
  begin
    perform 1 from public.actividades limit 1;
    raise exception 'FALLO: anon no debe leer actividades';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FALLO: anon no debe leer perfiles';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- profesional A
-- ---------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
declare
  v_dim integer := (select id from public.dimensiones where nombre = 'Salud');
  v_tipo integer := (select id from public.tipos_actividad where nombre = 'Taller');
  v_prog record;
  v_id integer;
  v_historica integer := (select min(id) from public.actividades where creado_por is null);
  n integer;
begin
  if public.rol_actual() <> 'profesional' then
    raise exception 'FALLO: rol_actual() debe ser profesional';
  end if;
  if (select count(*) from public.actividades) = 0 or (select count(*) from public.dimensiones) = 0 then
    raise exception 'FALLO: el profesional debe leer actividades y catálogos';
  end if;
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'FALLO: el profesional solo debe ver su propio perfil';
  end if;

  -- HU-01: registra sin indicar autor; el trigger asigna auth.uid() y deriva año y trimestre.
  insert into public.actividades (nombre, objetivo, dimension_id, tipo_actividad_id, fecha, anio, trimestre)
  values ('RLS prueba A', 'Actividad del profesional A', v_dim, v_tipo, date '2026-02-10', 0, 0)
  returning id into v_id;
  if (select creado_por from public.actividades where id = v_id) <> '00000000-0000-4000-8000-000000000001'
     or (select trimestre from public.actividades where id = v_id) <> 1
     or (select anio from public.actividades where id = v_id) <> 2026 then
    raise exception 'FALLO: el trigger debe asignar autor, año y trimestre';
  end if;
  perform set_config('prueba.actividad_a', v_id::text, true);

  -- HU-02: registra la cobertura de su actividad.
  select id, coordinacion_id into v_prog from public.programas_formacion order by id limit 1;
  insert into public.coberturas (actividad_id, coordinacion_id, programa_id, aprendices, fichas)
  values (v_id, v_prog.coordinacion_id, v_prog.id, 30, 1);

  -- Edita lo propio.
  update public.actividades set lugar = 'Auditorio' where id = v_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLO: el profesional debe poder editar su actividad'; end if;

  -- No puede registrar a nombre de otro.
  begin
    insert into public.actividades (nombre, objetivo, dimension_id, tipo_actividad_id, fecha, anio, trimestre, creado_por)
    values ('Suplantación', 'x', v_dim, v_tipo, date '2026-02-10', 0, 0, '00000000-0000-4000-8000-000000000002');
    raise exception 'FALLO: el profesional no debe registrar actividades a nombre de otro';
  exception when insufficient_privilege then null;
  end;

  -- No acepta fechas futuras.
  begin
    insert into public.actividades (nombre, objetivo, dimension_id, tipo_actividad_id, fecha, anio, trimestre)
    values ('Futura', 'x', v_dim, v_tipo, current_date + 1, 0, 0);
    raise exception 'FALLO: no se deben aceptar fechas futuras';
  exception when check_violation then null;
  end;

  -- No modifica ni elimina actividades de otros (históricas sin autor).
  update public.actividades set lugar = 'Otro' where id = v_historica;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: el profesional no debe editar actividades ajenas'; end if;
  delete from public.actividades where id = v_historica;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: el profesional no debe eliminar actividades ajenas'; end if;
  begin
    insert into public.coberturas (actividad_id, coordinacion_id, programa_id, aprendices, fichas)
    values (v_historica, v_prog.coordinacion_id, v_prog.id + 1, 5, 1);
    raise exception 'FALLO: el profesional no debe agregar cobertura a actividades ajenas';
  exception when insufficient_privilege then null;
  end;

  -- No modifica la configuración global.
  begin
    insert into public.coordinaciones (nombre) values ('Coordinación no autorizada');
    raise exception 'FALLO: el profesional no debe crear coordinaciones';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.metas (anio, trimestre, dimension_id, meta_actividades, meta_aprendices)
    values (2030, 1, v_dim, 1, 1);
    raise exception 'FALLO: el profesional no debe definir metas';
  exception when insufficient_privilege then null;
  end;
  update public.metas set meta_aprendices = 1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: el profesional no debe modificar metas'; end if;
  begin
    perform 1 from public.credenciales_locales;
    raise exception 'FALLO: credenciales_locales no debe ser accesible';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- profesional B: ve la actividad de A pero no la modifica
-- ---------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
declare
  v_id integer := current_setting('prueba.actividad_a')::integer;
  n integer;
begin
  if not exists (select 1 from public.actividades where id = v_id) then
    raise exception 'FALLO: el profesional B debe ver el historial completo';
  end if;
  update public.actividades set nombre = 'Cambiada por B' where id = v_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: B no debe editar la actividad de A'; end if;
  update public.coberturas set aprendices = 1 where actividad_id = v_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: B no debe editar la cobertura de A'; end if;
  delete from public.coberturas where actividad_id = v_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: B no debe eliminar la cobertura de A'; end if;
  delete from public.actividades where id = v_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: B no debe eliminar la actividad de A'; end if;
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- directivo: solo lectura
-- ---------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
set local role authenticated;
do $$
declare
  v_id integer := current_setting('prueba.actividad_a')::integer;
  v_dim integer := (select id from public.dimensiones order by id limit 1);
  n integer;
begin
  if (select count(*) from public.actividades) = 0 or (select count(*) from public.coberturas) = 0
     or (select count(*) from public.metas) = 0 then
    raise exception 'FALLO: el directivo debe leer actividades, coberturas y metas';
  end if;
  begin
    insert into public.actividades (nombre, objetivo, dimension_id, tipo_actividad_id, fecha, anio, trimestre)
    values ('Directivo', 'x', v_dim, (select id from public.tipos_actividad limit 1), date '2026-01-10', 0, 0);
    raise exception 'FALLO: el directivo no debe registrar actividades';
  exception when insufficient_privilege then null;
  end;
  update public.actividades set lugar = 'x' where id = v_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: el directivo no debe editar actividades'; end if;
  delete from public.actividades where id = v_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO: el directivo no debe eliminar actividades'; end if;
  begin
    insert into public.metas (anio, trimestre, dimension_id, meta_actividades, meta_aprendices)
    values (2030, 2, v_dim, 1, 1);
    raise exception 'FALLO: el directivo no debe definir metas';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.dimensiones (nombre) values ('Dimensión no autorizada');
    raise exception 'FALLO: el directivo no debe crear dimensiones';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- usuario autenticado sin perfil (o con rol en user_metadata): no ve nada
-- ---------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000006';
set local role authenticated;
do $$
begin
  if public.rol_actual() is not null then
    raise exception 'FALLO: un rol en user_metadata no debe reconocerse';
  end if;
  if (select count(*) from public.actividades) <> 0 or (select count(*) from public.dimensiones) <> 0 then
    raise exception 'FALLO: un usuario sin perfil no debe leer datos';
  end if;
  begin
    insert into public.actividades (nombre, objetivo, dimension_id, tipo_actividad_id, fecha, anio, trimestre)
    values ('Sin rol', 'x', 1, 1, date '2026-01-10', 0, 0);
    raise exception 'FALLO: un usuario sin perfil no debe registrar';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- coordinador: supervisa y configura
-- ---------------------------------------------------------------------
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$
declare
  v_id integer := current_setting('prueba.actividad_a')::integer;
  v_dim integer := (select id from public.dimensiones order by id limit 1);
  n integer;
begin
  if (select count(*) from public.profiles where email like '%@prueba.test') <> 4 then
    raise exception 'FALLO: el coordinador debe ver todos los perfiles';
  end if;
  update public.actividades set lugar = 'Revisado por coordinación' where id = v_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLO: el coordinador debe editar cualquier actividad'; end if;
  update public.coberturas set aprendices = 31 where actividad_id = v_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLO: el coordinador debe editar cualquier cobertura'; end if;
  insert into public.coordinaciones (nombre) values ('Coordinación de prueba RLS');
  insert into public.metas (anio, trimestre, dimension_id, meta_actividades, meta_aprendices)
  values (2030, 3, v_dim, 2, 50)
  on conflict (anio, trimestre, dimension_id) do update set meta_aprendices = excluded.meta_aprendices;
  delete from public.actividades where id = v_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLO: el coordinador debe poder eliminar actividades'; end if;
  if exists (select 1 from public.coberturas where actividad_id = v_id) then
    raise exception 'FALLO: eliminar la actividad debe eliminar su cobertura';
  end if;
end;
$$;
reset role;

-- ---------------------------------------------------------------------
-- Realtime y funciones auxiliares
-- ---------------------------------------------------------------------
do $$
begin
  if (select count(*) from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public'
        and tablename in ('actividades', 'coberturas', 'metas', 'coordinaciones', 'programas_formacion')) <> 5 then
    raise exception 'FALLO: actividades, coberturas, metas y catálogos deben estar en la publicación supabase_realtime';
  end if;
  if has_function_privilege('anon', 'public.rol_actual()', 'execute') then
    raise exception 'FALLO: anon no debe ejecutar rol_actual()';
  end if;
end;
$$;

rollback;
\echo 'RLS: todas las verificaciones por rol pasaron.'
