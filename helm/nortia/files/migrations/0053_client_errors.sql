-- 0053 · Registro de errores de las apps
-- En simple: cuando la web, el panel o Android fallan, guardan aquí un resumen
-- técnico sin datos personales. Los fallos iguales se agrupan en una sola fila.

create table if not exists public.client_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  app text not null check (app in ('web', 'admin', 'android')),
  version text not null,
  message text not null,
  stack text not null default '',
  screen text not null default '',
  occurrences integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz
);

comment on table public.client_errors is
  'Fallos de las apps agrupados por huella, sin cuenta ni ubicación.';

create index if not exists client_errors_last_seen_idx
  on public.client_errors (last_seen_at desc);
create index if not exists client_errors_first_seen_idx
  on public.client_errors (first_seen_at);

alter table public.client_errors enable row level security;

-- Nadie escribe directamente: solo con las funciones de abajo.
revoke all on public.client_errors from anon, authenticated;
grant select on public.client_errors to authenticated;
grant all on public.client_errors to service_role;

drop policy if exists client_errors_admin_select on public.client_errors;
create policy client_errors_admin_select on public.client_errors
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists mfa_required on public.client_errors;
create policy mfa_required on public.client_errors
  as restrictive for all to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));

-- ─────────────────────────────────────────────────────────────
-- Informar de un fallo. También pueden los invitados.
-- ─────────────────────────────────────────────────────────────

create or replace function public.report_client_error(
  p_app text,
  p_version text,
  p_message text,
  p_stack text default '',
  p_screen text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message text := left(trim(coalesce(p_message, '')), 500);
  v_version text := left(trim(coalesce(p_version, '')), 40);
  v_stack text := left(coalesce(p_stack, ''), 6000);
  v_fingerprint text;
begin
  if p_app is null or p_app not in ('web', 'admin', 'android')
    or v_message = '' or v_version = '' then
    return;
  end if;

  -- Los números cambian en cada caso ("índice 5 de 3"): no forman parte de la
  -- huella. De la traza bastan las primeras líneas; la primera repite el mensaje.
  v_fingerprint := md5(concat_ws(
    E'\n',
    p_app,
    v_version,
    regexp_replace(v_message, '\d+', '#', 'g'),
    regexp_replace(split_part(v_stack, E'\n', 1), '\d+', '#', 'g'),
    array_to_string((string_to_array(v_stack, E'\n'))[2:4], E'\n')
  ));

  -- Si vuelve a pasar después de darlo por resuelto, se reabre.
  update public.client_errors
  set occurrences = occurrences + 1,
      last_seen_at = now(),
      resolved_at = null
  where fingerprint = v_fingerprint;
  if found then
    return;
  end if;

  -- Tope de fallos distintos por hora: la función es pública y no debe servir
  -- para llenar la base. El candado evita que llegadas simultáneas lo superen.
  perform pg_advisory_xact_lock(hashtext('nortia_client_errors'));
  if (
    select count(*) from public.client_errors
    where first_seen_at > now() - interval '1 hour'
  ) >= 100 then
    return;
  end if;

  insert into public.client_errors (
    fingerprint, app, version, message, stack, screen
  )
  values (
    v_fingerprint, p_app, v_version, v_message, v_stack,
    left(coalesce(p_screen, ''), 120)
  )
  on conflict (fingerprint) do update
    set occurrences = public.client_errors.occurrences + 1,
        last_seen_at = now(),
        resolved_at = null;
end;
$$;

comment on function public.report_client_error(text, text, text, text, text) is
  'Guarda un fallo de una app, agrupado con los iguales.';

revoke all on function public.report_client_error(text, text, text, text, text)
  from public;
grant execute on function public.report_client_error(text, text, text, text, text)
  to anon, authenticated, service_role;

create or replace function public.resolve_client_error(
  p_id uuid,
  p_resolved boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo administración.' using errcode = '42501';
  end if;

  update public.client_errors
  set resolved_at = case when p_resolved then now() end
  where id = p_id;
end;
$$;

comment on function public.resolve_client_error(uuid, boolean) is
  'Marca un fallo como resuelto o lo reabre. Solo administración.';

revoke all on function public.resolve_client_error(uuid, boolean)
  from public, anon;
grant execute on function public.resolve_client_error(uuid, boolean)
  to authenticated, service_role;

-- ─────────────────────────────────────────────────────────────
-- Los fallos que no se repiten en 90 días se borran
-- ─────────────────────────────────────────────────────────────

do $$
begin
  if exists (
    select 1 from cron.job where jobname = 'nortia-purge-client-errors'
  ) then
    perform cron.unschedule('nortia-purge-client-errors');
  end if;

  perform cron.schedule(
    'nortia-purge-client-errors',
    '15 4 * * *',
    $job$delete from public.client_errors where last_seen_at < now() - interval '90 days'$job$
  );
end;
$$;
