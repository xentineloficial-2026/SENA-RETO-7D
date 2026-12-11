-- =====================================================================
-- 003_realtime.sql · Supabase Realtime · Bienestar al Aprendiz (RETO D)
--
-- Agrega las tablas que alimentan dashboard, indicadores, informes y catálogos a la publicación
-- `supabase_realtime`. El frontend se suscribe con supabase.channel(...).on('postgres_changes', ...)
-- y cada usuario recibe solo los cambios de las filas que sus políticas RLS le permiten leer.
-- Idempotente.
-- =====================================================================
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['actividades', 'coberturas', 'metas', 'coordinaciones', 'programas_formacion'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
