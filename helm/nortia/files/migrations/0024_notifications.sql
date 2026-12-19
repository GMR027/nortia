-- 0024 · Centro de notificaciones
-- En simple: cada aviso tiene una categoría, caduca a los 30 días y puede
-- enviarse como notificación push respetando las preferencias de la persona.

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'notification_category'
  ) then
    create type public.notification_category as enum (
      'system',
      'traffic',
      'updates',
      'social',
      'promotions'
    );
  end if;
end;
$$;

alter table public.notifications
  add column if not exists category public.notification_category
    not null default 'system',
  add column if not exists expires_at timestamptz;

update public.notifications
set category = case
  when type = 'route' then 'traffic'::public.notification_category
  when type in ('place', 'offline', 'photo') then 'updates'::public.notification_category
  else 'system'::public.notification_category
end
where category = 'system';

update public.notifications
set expires_at = created_at + interval '30 days'
where expires_at is null;

alter table public.notifications
  alter column expires_at set default (now() + interval '30 days'),
  alter column expires_at set not null;

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_category_idx
  on public.notifications (user_id, category, created_at desc);

create index if not exists notifications_unread_idx
  on public.notifications (user_id)
  where read_at is null;

create index if not exists notifications_expires_idx
  on public.notifications (expires_at);

comment on column public.notifications.category is
  'Grupo visible en el centro de notificaciones.';

comment on column public.notifications.expires_at is
  'Los avisos se conservan 30 días y después se borran.';

-- ─────────────────────────────────────────────────────────────
-- Preferencias
-- ─────────────────────────────────────────────────────────────

alter table public.notification_preferences
  add column if not exists notify_system boolean not null default true,
  add column if not exists notify_traffic boolean not null default true,
  add column if not exists notify_updates boolean not null default true,
  add column if not exists notify_social boolean not null default true,
  add column if not exists notify_promotions boolean not null default true,
  add column if not exists quiet_hours_enabled boolean not null default false,
  add column if not exists quiet_hours_timezone text not null default 'UTC';

update public.notification_preferences
set notify_system = admin_messages,
    notify_traffic = route_updates,
    notify_updates = (place_updates or offline_ready)
where admin_messages is not null;

alter table public.notification_preferences
  drop column if exists place_updates,
  drop column if exists route_updates,
  drop column if exists offline_ready,
  drop column if exists admin_messages;

alter table public.notification_preferences
  drop constraint if exists notification_preferences_quiet_hours_enabled;

alter table public.notification_preferences
  add constraint notification_preferences_quiet_hours_enabled check (
    not quiet_hours_enabled
    or (quiet_hours_start is not null and quiet_hours_end is not null)
  );

comment on column public.notification_preferences.quiet_hours_timezone is
  'Zona horaria del navegador para interpretar el horario de silencio.';

-- ─────────────────────────────────────────────────────────────
-- Permisos y vencimiento
-- ─────────────────────────────────────────────────────────────

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated
  using (auth.uid() = user_id and expires_at > now());

create or replace function public.notification_push_allowed(
  target_user uuid,
  target_category public.notification_category
)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  prefs public.notification_preferences%rowtype;
  notifications_enabled boolean;
  local_time time;
  quiet_start time;
  quiet_end time;
begin
  select coalesce(
    (select settings.notifications_enabled
     from public.user_settings settings
     where settings.user_id = target_user),
    true
  )
  into notifications_enabled;

  if notifications_enabled is false then
    return 'notifications_disabled';
  end if;

  select * into prefs
  from public.notification_preferences
  where user_id = target_user;

  if not found then
    return 'allowed';
  end if;

  if not prefs.push_enabled then
    return 'push_disabled';
  end if;

  if not (case target_category
    when 'system' then prefs.notify_system
    when 'traffic' then prefs.notify_traffic
    when 'updates' then prefs.notify_updates
    when 'social' then prefs.notify_social
    when 'promotions' then prefs.notify_promotions
  end) then
    return 'category_disabled';
  end if;

  if prefs.quiet_hours_enabled
     and prefs.quiet_hours_start is not null
     and prefs.quiet_hours_end is not null then
    local_time := (now() at time zone prefs.quiet_hours_timezone)::time;
    quiet_start := prefs.quiet_hours_start;
    quiet_end := prefs.quiet_hours_end;

    if quiet_start = quiet_end then
      return 'quiet_hours';
    elsif quiet_start < quiet_end then
      if local_time >= quiet_start and local_time < quiet_end then
        return 'quiet_hours';
      end if;
    else
      if local_time >= quiet_start or local_time < quiet_end then
        return 'quiet_hours';
      end if;
    end if;
  end if;

  return 'allowed';
exception
  when others then
    -- Una zona horaria inválida no debe romper el envío de avisos.
    return 'allowed';
end;
$$;

comment on function public.notification_push_allowed(uuid, public.notification_category) is
  'Decide si un aviso puede enviarse por push según las preferencias.';

revoke all on function public.notification_push_allowed(uuid, public.notification_category) from public;
grant execute on function public.notification_push_allowed(uuid, public.notification_category) to service_role;

create or replace function public.purge_expired_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from public.notifications
  where expires_at <= now();

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

comment on function public.purge_expired_notifications() is
  'Borra los avisos que ya cumplieron sus 30 días.';

revoke all on function public.purge_expired_notifications() from public;
grant execute on function public.purge_expired_notifications() to service_role;

-- ─────────────────────────────────────────────────────────────
-- Suscripciones push
-- ─────────────────────────────────────────────────────────────

create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Necesitas iniciar sesión para activar los avisos.';
  end if;

  -- Si la misma persona entra con otra cuenta en este navegador, la
  -- suscripción debe pasar a la cuenta actual, no quedar duplicada.
  delete from public.push_subscriptions
  where endpoint = p_endpoint
    and user_id <> current_user_id;

  insert into public.push_subscriptions (
    user_id,
    endpoint,
    p256dh,
    auth,
    user_agent
  )
  values (
    current_user_id,
    p_endpoint,
    p_p256dh,
    p_auth,
    p_user_agent
  )
  on conflict (endpoint) do update
  set user_id = excluded.user_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      user_agent = excluded.user_agent;
end;
$$;

comment on function public.register_push_subscription(text, text, text, text) is
  'Registra la suscripción push de este navegador para la cuenta actual.';

revoke all on function public.register_push_subscription(text, text, text, text) from public;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Realtime
-- ─────────────────────────────────────────────────────────────

alter table public.notifications replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Aviso de foto rechazada con su categoría
-- ─────────────────────────────────────────────────────────────

create or replace function public.notify_photo_rejected()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  notifications_enabled boolean;
  place_name text;
begin
  select coalesce(settings.notifications_enabled, true)
  into notifications_enabled
  from public.user_settings settings
  where settings.user_id = new.user_id;

  if notifications_enabled is false then
    return new;
  end if;

  select name
  into place_name
  from public.saved_places
  where id = new.place_id;

  insert into public.notifications (
    user_id,
    type,
    category,
    title_es,
    title_en,
    body_es,
    body_en,
    data,
    link_url
  )
  values (
    new.user_id,
    'photo',
    'updates',
    'Tu foto fue rechazada',
    'Your photo was rejected',
    'La foto de "' || coalesce(place_name, 'tu lugar') ||
      '" no cumple las normas. Puedes revisarla en Mis lugares.',
    'The photo for "' || coalesce(place_name, 'your place') ||
      '" does not follow the rules. You can review it in My places.',
    jsonb_build_object(
      'photo_id', new.id,
      'place_id', new.place_id,
      'status', new.status
    ),
    '/places/' || new.place_id
  );

  return new;
end;
$$;

comment on function public.notify_photo_rejected() is
  'Crea un aviso en la bandeja cuando una foto pasa a rechazada.';

revoke all on function public.notify_photo_rejected() from public;

-- ─────────────────────────────────────────────────────────────
-- Push automático
-- ─────────────────────────────────────────────────────────────

create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.dispatch_notification_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  service_key text;
begin
  select decrypted_secret
  into service_key
  from vault.decrypted_secrets
  where name = 'nortia_service_role_key';

  if service_key is null then
    -- La llave se configura al aplicar las migraciones; si falta, el aviso
    -- sigue guardándose y solo se omite el push.
    return new;
  end if;

  begin
    perform net.http_post(
      url := 'http://kong:8000/functions/v1/send-push',
      body := jsonb_build_object('notification_id', new.id),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      )
    );
  exception
    when others then
      raise warning 'No se pudo encolar el push del aviso %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

comment on function public.dispatch_notification_push() is
  'Envía el aviso recién creado a la función de push.';

revoke all on function public.dispatch_notification_push() from public;

drop trigger if exists notifications_dispatch_push on public.notifications;
create trigger notifications_dispatch_push
  after insert on public.notifications
  for each row
  execute function public.dispatch_notification_push();

-- Limpieza diaria. El horario es UTC y no depende de que la app esté abierta.
do $$
begin
  if exists (
    select 1 from cron.job where jobname = 'nortia-purge-notifications'
  ) then
    perform cron.unschedule('nortia-purge-notifications');
  end if;

  perform cron.schedule(
    'nortia-purge-notifications',
    '15 4 * * *',
    'select public.purge_expired_notifications()'
  );
end;
$$;
