-- =====================================================================
-- 002_rls.sql · Row Level Security por rol · Bienestar al Aprendiz (RETO D)
--
-- Matriz (igual a backend/app/permisos.py):
--   profesional : lee catálogos, actividades, coberturas y metas; registra actividades y cobertura;
--                 modifica o elimina SOLO lo que registró.
--   coordinador : lee todo; modifica cualquier actividad o cobertura; administra catálogos y metas.
--   directivo   : solo lectura (indicadores y reportes consolidados).
--   anon        : sin acceso.
--
-- La API (FastAPI) se conecta como propietario de las tablas y aplica la misma matriz en cada
-- endpoint. Estas políticas protegen el acceso directo (supabase-js, API REST de Supabase) y
-- filtran los eventos de Supabase Realtime que recibe cada usuario. Idempotente.
-- =====================================================================

-- Rol del usuario autenticado (null si no tiene perfil activo).
-- security definer: lee profiles sin depender de sus propias políticas (evita recursión).
create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.activo
$$;
revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated;

-- ---------------------------------------------------------------------
-- Privilegios base (las políticas restringen fila por fila)
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.credenciales_locales, public.dimensiones, public.tipos_actividad,
              public.coordinaciones, public.programas_formacion, public.actividades, public.coberturas,
              public.metas
  from anon;
revoke all on public.credenciales_locales from authenticated;

grant select on public.profiles to authenticated;
grant select, insert, update on public.dimensiones, public.tipos_actividad, public.coordinaciones,
                                public.programas_formacion to authenticated;
grant select, insert, update, delete on public.actividades, public.coberturas, public.metas to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.profiles             enable row level security;
alter table public.credenciales_locales enable row level security;
alter table public.dimensiones          enable row level security;
alter table public.tipos_actividad      enable row level security;
alter table public.coordinaciones       enable row level security;
alter table public.programas_formacion  enable row level security;
alter table public.actividades          enable row level security;
alter table public.coberturas           enable row level security;
alter table public.metas                enable row level security;

-- ---------------------------------------------------------------------
-- profiles: cada usuario ve su perfil; el coordinador ve todos. Los cambios de rol los hace un
-- administrador (app_metadata en Supabase Auth o SQL con service role).
-- ---------------------------------------------------------------------
drop policy if exists perfiles_lectura on public.profiles;
create policy perfiles_lectura on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.rol_actual()) = 'coordinador');

-- ---------------------------------------------------------------------
-- Catálogos: lectura para cualquier rol; escritura solo coordinador.
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['dimensiones', 'tipos_actividad', 'coordinaciones', 'programas_formacion'] loop
    execute format('drop policy if exists %I on public.%I', t || '_lectura', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select public.rol_actual()) is not null)',
      t || '_lectura', t);
    execute format('drop policy if exists %I on public.%I', t || '_alta', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.rol_actual()) = ''coordinador'')',
      t || '_alta', t);
    execute format('drop policy if exists %I on public.%I', t || '_edicion', t);
    execute format(
      'create policy %I on public.%I for update to authenticated '
      'using ((select public.rol_actual()) = ''coordinador'') with check ((select public.rol_actual()) = ''coordinador'')',
      t || '_edicion', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- actividades
-- ---------------------------------------------------------------------
drop policy if exists actividades_lectura on public.actividades;
create policy actividades_lectura on public.actividades
  for select to authenticated
  using ((select public.rol_actual()) is not null);

drop policy if exists actividades_registro on public.actividades;
create policy actividades_registro on public.actividades
  for insert to authenticated
  with check (
    (select public.rol_actual()) in ('profesional', 'coordinador')
    and creado_por = (select auth.uid())
  );

drop policy if exists actividades_edicion on public.actividades;
create policy actividades_edicion on public.actividades
  for update to authenticated
  using (
    (select public.rol_actual()) = 'coordinador'
    or ((select public.rol_actual()) = 'profesional' and creado_por = (select auth.uid()))
  )
  with check (
    (select public.rol_actual()) = 'coordinador'
    or ((select public.rol_actual()) = 'profesional' and creado_por = (select auth.uid()))
  );

drop policy if exists actividades_eliminacion on public.actividades;
create policy actividades_eliminacion on public.actividades
  for delete to authenticated
  using (
    (select public.rol_actual()) = 'coordinador'
    or ((select public.rol_actual()) = 'profesional' and creado_por = (select auth.uid()))
  );

-- ---------------------------------------------------------------------
-- coberturas: misma regla que la actividad a la que pertenecen
-- ---------------------------------------------------------------------
create or replace function public.puede_modificar_actividad(p_actividad_id integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case public.rol_actual()
    when 'coordinador' then true
    when 'profesional' then exists (
      select 1 from public.actividades a where a.id = p_actividad_id and a.creado_por = auth.uid())
    else false
  end
$$;
revoke all on function public.puede_modificar_actividad(integer) from public, anon;
grant execute on function public.puede_modificar_actividad(integer) to authenticated;

drop policy if exists coberturas_lectura on public.coberturas;
create policy coberturas_lectura on public.coberturas
  for select to authenticated
  using ((select public.rol_actual()) is not null);

drop policy if exists coberturas_registro on public.coberturas;
create policy coberturas_registro on public.coberturas
  for insert to authenticated
  with check (public.puede_modificar_actividad(actividad_id));

drop policy if exists coberturas_edicion on public.coberturas;
create policy coberturas_edicion on public.coberturas
  for update to authenticated
  using (public.puede_modificar_actividad(actividad_id))
  with check (public.puede_modificar_actividad(actividad_id));

drop policy if exists coberturas_eliminacion on public.coberturas;
create policy coberturas_eliminacion on public.coberturas
  for delete to authenticated
  using (public.puede_modificar_actividad(actividad_id));

-- ---------------------------------------------------------------------
-- metas: lectura para cualquier rol; escritura solo coordinador
-- ---------------------------------------------------------------------
drop policy if exists metas_lectura on public.metas;
create policy metas_lectura on public.metas
  for select to authenticated
  using ((select public.rol_actual()) is not null);

drop policy if exists metas_gestion on public.metas;
create policy metas_gestion on public.metas
  for all to authenticated
  using ((select public.rol_actual()) = 'coordinador')
  with check ((select public.rol_actual()) = 'coordinador');

-- credenciales_locales: RLS activo y sin políticas = ningún acceso desde el cliente.
