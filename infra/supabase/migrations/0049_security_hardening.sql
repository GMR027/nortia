-- 0049 · Refuerzo de seguridad
-- En simple: si la cuenta tiene la app de autenticación activada, la contraseña
-- sola ya no basta para leer datos. Además se borran las exportaciones vencidas
-- y la ubicación empieza apagada en las cuentas nuevas.

-- ─────────────────────────────────────────────────────────────
-- Segundo paso exigido en la base
-- ─────────────────────────────────────────────────────────────

create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or not exists (
      select 1
      from auth.mfa_factors f
      where f.user_id = auth.uid()
        and f.status = 'verified'
        and f.factor_type::text <> 'recovery_code'
    );
$$;

comment on function public.mfa_satisfied() is
  'Falso si la cuenta tiene un segundo factor y esta sesión aún no lo verificó.';

revoke all on function public.mfa_satisfied() from public;
grant execute on function public.mfa_satisfied() to anon, authenticated, service_role;

-- Restrictiva: se suma a las políticas que ya existen, no las sustituye.
do $$
declare
  target text;
begin
  foreach target in array array[
    'admin_audit_log', 'announcement_reads', 'data_exports',
    'legal_acceptances', 'notification_preferences', 'notifications',
    'offline_downloads', 'offline_regions', 'photo_reports', 'photos',
    'poi_categories', 'profiles', 'push_subscriptions', 'saved_places',
    'support_tickets', 'tracks', 'user_settings', 'user_version_seen'
  ]
  loop
    execute format('drop policy if exists mfa_required on public.%I', target);
    execute format(
      'create policy mfa_required on public.%I as restrictive for all '
      'to authenticated using ((select public.mfa_satisfied())) '
      'with check ((select public.mfa_satisfied()))',
      target
    );
  end loop;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin'::public.user_role, 'super_admin'::public.user_role)
  ) and public.mfa_satisfied();
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'super_admin'::public.user_role
  ) and public.mfa_satisfied();
$$;

-- Las funciones security definer se saltan las políticas: se revisan aparte.
create or replace function public.list_my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_agent text,
  ip inet,
  aal text,
  is_current boolean
)
language sql
stable
security definer
set search_path = auth, public
as $$
  select
    s.id,
    s.created_at,
    s.updated_at,
    s.user_agent,
    s.ip,
    s.aal::text,
    s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  from auth.sessions s
  where s.user_id = auth.uid()
    and public.mfa_satisfied()
  order by s.updated_at desc nulls last;
$$;

create or replace function public.support_my_tickets()
returns table (
  id uuid,
  ticket_number bigint,
  subject text,
  description text,
  category public.ticket_category,
  status public.ticket_status,
  admin_notes text,
  admin_notes_at timestamptz,
  attachment_bucket text,
  attachment_path text,
  attachment_name text,
  attachment_mime_type text,
  attachment_size_bytes bigint,
  created_at timestamptz,
  updated_at timestamptz,
  closed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.mfa_satisfied() then
    return;
  end if;

  return query
  select
    t.id,
    t.ticket_number,
    t.subject,
    t.description,
    t.category,
    t.status,
    t.admin_notes,
    t.admin_notes_at,
    t.attachment_bucket,
    t.attachment_path,
    t.attachment_name,
    t.attachment_mime_type,
    t.attachment_size_bytes,
    t.created_at,
    t.updated_at,
    t.closed_at
  from public.support_tickets t
  where t.user_id = auth.uid()
  order by t.created_at desc;
end;
$$;

-- Tickets y suscripciones push se crean con funciones security definer: el
-- disparador evita que una sesión a medias reciba avisos o abra tickets.
create or replace function public.require_mfa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.mfa_satisfied() then
    raise exception 'Falta verificar el segundo paso.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.require_mfa() from public;

drop trigger if exists support_tickets_require_mfa on public.support_tickets;
create trigger support_tickets_require_mfa
  before insert on public.support_tickets
  for each row execute function public.require_mfa();

drop trigger if exists push_subscriptions_require_mfa on public.push_subscriptions;
create trigger push_subscriptions_require_mfa
  before insert or update on public.push_subscriptions
  for each row execute function public.require_mfa();

-- ─────────────────────────────────────────────────────────────
-- Ubicación apagada hasta que la persona la active
-- ─────────────────────────────────────────────────────────────

-- Las cuentas que ya existen conservan su valor.
alter table public.user_settings
  alter column location_consent set default false;

-- ─────────────────────────────────────────────────────────────
-- Exportaciones vencidas
-- ─────────────────────────────────────────────────────────────

create index if not exists data_exports_expiry_idx
  on public.data_exports (expires_at)
  where status = 'ready';

-- Los archivos de Storage no se pueden borrar con SQL: lo hace una función Edge.
create or replace function public.request_export_purge()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  service_key text;
begin
  if not exists (
    select 1 from public.data_exports
    where status = 'ready' and expires_at <= now()
  ) then
    return;
  end if;

  select decrypted_secret
  into service_key
  from vault.decrypted_secrets
  where name = 'nortia_service_role_key';

  if service_key is null then
    raise warning 'Falta nortia_service_role_key: no se borran exportaciones.';
    return;
  end if;

  perform net.http_post(
    url := 'http://kong:8000/functions/v1/purge-exports',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_key
    )
  );
end;
$$;

comment on function public.request_export_purge() is
  'Pide borrar los ZIP de datos personales que ya vencieron.';

revoke all on function public.request_export_purge() from public;
grant execute on function public.request_export_purge() to service_role;

do $$
begin
  if exists (
    select 1 from cron.job where jobname = 'nortia-purge-exports'
  ) then
    perform cron.unschedule('nortia-purge-exports');
  end if;

  perform cron.schedule(
    'nortia-purge-exports',
    '25 * * * *',
    'select public.request_export_purge()'
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Historial de migraciones e índices que faltaban
-- ─────────────────────────────────────────────────────────────

alter table public.schema_migrations enable row level security;

create index if not exists notices_created_by_idx
  on public.notices (created_by);
create index if not exists photo_reports_reviewed_by_idx
  on public.photo_reports (reviewed_by);
create index if not exists photo_reports_resolved_by_idx
  on public.photo_reports (resolved_by);
create index if not exists global_settings_updated_by_idx
  on public.global_settings (updated_by);
create index if not exists support_tickets_admin_notes_by_idx
  on public.support_tickets (admin_notes_by);
create index if not exists profiles_banned_by_idx
  on public.profiles (banned_by);
