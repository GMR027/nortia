-- Revisión del esquema de Nortia.
-- En simple: comprueba que las tablas, la seguridad y los datos iniciales estén bien.

do $$
declare
  expected_tables text[] := array[
    'profiles',
    'user_settings',
    'notification_preferences',
    'legal_documents',
    'legal_acceptances',
    'app_versions',
    'notices',
    'poi_categories',
    'saved_places',
    'photos',
    'photo_reports',
    'tracks',
    'notifications',
    'push_subscriptions',
    'offline_regions',
    'offline_downloads',
    'support_tickets',
    'admin_audit_log',
    'data_exports',
    'global_settings'
  ];
  missing_tables text;
  rls_off text;
  missing_profiles bigint;
begin
  select string_agg(t, ', ')
  into missing_tables
  from unnest(expected_tables) as t
  where not exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = t
  );

  if missing_tables is not null then
    raise exception 'Faltan tablas: %', missing_tables;
  end if;

  select string_agg(tablename, ', ')
  into rls_off
  from pg_tables
  where schemaname = 'public'
    and tablename = any(expected_tables)
    and not rowsecurity;

  if rls_off is not null then
    raise exception 'RLS está apagado en: %', rls_off;
  end if;

  if (select count(*) from public.poi_categories) < 12 then
    raise exception 'Faltan categorías de POI.';
  end if;

  if (select count(*) from public.global_settings) < 4 then
    raise exception 'Faltan ajustes globales.';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'is_admin'
  ) then
    raise exception 'Falta la función is_admin().';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'log_admin_action'
  ) then
    raise exception 'Falta la función log_admin_action().';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and tgname = 'on_auth_user_created'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de perfil para cuentas nuevas.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and tgname = 'on_auth_user_created_preferences'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de preferencias para cuentas nuevas.';
  end if;

  select count(*)
  into missing_profiles
  from auth.users u
  left join public.profiles p on p.id = u.id
  where p.id is null;

  if missing_profiles > 0 then
    raise exception 'Hay % cuenta(s) sin perfil. Ejecuta el backfill.', missing_profiles;
  end if;
end;
$$;

select
  'OK' as resultado,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in (
    'profiles', 'user_settings', 'notification_preferences', 'legal_documents',
    'legal_acceptances', 'app_versions', 'notices', 'poi_categories', 'saved_places',
    'photos', 'photo_reports', 'tracks', 'notifications', 'push_subscriptions',
    'offline_regions', 'offline_downloads', 'support_tickets', 'admin_audit_log',
    'data_exports', 'global_settings'
  )) as tablas,
  (select count(*) from public.poi_categories) as categorias,
  (select count(*) from public.global_settings) as ajustes,
  (select count(*) from pg_tables where schemaname = 'public' and rowsecurity) as tablas_con_rls;
