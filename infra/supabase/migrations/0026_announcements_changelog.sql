-- 0026 · Avisos y changelog
-- En simple: los avisos ya existen en `notices`. Añadimos quién los ha leído o
-- descartado, el changelog de cada versión y un aviso automático al publicar.

alter table public.app_versions
  add column if not exists changelog_md text,
  add column if not exists changelog_md_en text,
  add column if not exists is_stable boolean not null default true;

comment on column public.app_versions.changelog_md is
  'Cambios de la versión en Markdown, en español.';
comment on column public.app_versions.changelog_md_en is
  'Cambios de la versión en Markdown, en inglés.';
comment on column public.app_versions.is_stable is
  'Solo las versiones estables aparecen en Novedades y generan aviso.';

create index if not exists app_versions_stable_released_idx
  on public.app_versions (is_stable, released_at desc);

-- ─────────────────────────────────────────────────────────────
-- Lecturas y descartes de avisos
-- ─────────────────────────────────────────────────────────────

create table if not exists public.announcement_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  announcement_id uuid not null references public.notices (id) on delete cascade,
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, announcement_id)
);

comment on table public.announcement_reads is
  'Qué avisos ha visto o descartado cada persona.';

create index if not exists announcement_reads_user_idx
  on public.announcement_reads (user_id, created_at desc);
create index if not exists announcement_reads_announcement_idx
  on public.announcement_reads (announcement_id);

alter table public.announcement_reads enable row level security;

create policy "announcement_reads_select_own" on public.announcement_reads
  for select to authenticated
  using (auth.uid() = user_id);
create policy "announcement_reads_insert_own" on public.announcement_reads
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy "announcement_reads_update_own" on public.announcement_reads
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "announcement_reads_delete_own" on public.announcement_reads
  for delete to authenticated
  using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────
-- Versiones vistas
-- ─────────────────────────────────────────────────────────────

create table if not exists public.user_version_seen (
  user_id uuid not null references auth.users (id) on delete cascade,
  version_id uuid not null references public.app_versions (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, version_id)
);

comment on table public.user_version_seen is
  'Qué versiones del changelog ha visto cada persona.';

create index if not exists user_version_seen_user_idx
  on public.user_version_seen (user_id, seen_at desc);
create index if not exists user_version_seen_version_idx
  on public.user_version_seen (version_id);

alter table public.user_version_seen enable row level security;

create policy "user_version_seen_select_own" on public.user_version_seen
  for select to authenticated
  using (auth.uid() = user_id);
create policy "user_version_seen_insert_own" on public.user_version_seen
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy "user_version_seen_update_own" on public.user_version_seen
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "user_version_seen_delete_own" on public.user_version_seen
  for delete to authenticated
  using (auth.uid() = user_id);

-- El historial de avisos ya publicados es visible para las cuentas. La
-- política pública sigue mostrando solo los activos.
drop policy if exists "notices_authenticated_history_read" on public.notices;
create policy "notices_authenticated_history_read" on public.notices
  for select to authenticated
  using (starts_at <= now());

-- ─────────────────────────────────────────────────────────────
-- Semilla del changelog
-- ─────────────────────────────────────────────────────────────

insert into public.app_versions (
  version,
  notes_es,
  notes_en,
  changelog_md,
  changelog_md_en,
  is_stable,
  released_at
)
values (
  '0.1.0',
  'Primera versión de Nortia.',
  'First version of Nortia.',
  E'## Primera versión\n\n- Mapa con estilos Mercedes, noche y satélite.\n- Lugares guardados, rutas con Valhalla y navegación.\n- Mapas y datos sin conexión.\n- Notificaciones en la app y push.',
  E'## First version\n\n- Map with Mercedes, night and satellite styles.\n- Saved places, Valhalla routes and navigation.\n- Offline maps and data.\n- In-app notifications and push.',
  true,
  now()
)
on conflict (version) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Aviso automático al publicar una versión estable
-- ─────────────────────────────────────────────────────────────

create or replace function public.notify_new_app_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not new.is_stable then
    return new;
  end if;

  update public.global_settings
  set value = to_jsonb(new.version)
  where key = 'current_version';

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
  select
    u.id,
    'system',
    'updates',
    'Nortia ' || new.version || ' ya está disponible',
    'Nortia ' || new.version || ' is available',
    'Hay una versión nueva. Mira las novedades y actualiza cuando puedas.',
    'A new version is available. See what is new and update when you can.',
    jsonb_build_object('version_id', new.id, 'version', new.version),
    '/whats-new?version=' || new.id
  from auth.users u
  left join public.user_settings s on s.user_id = u.id
  where coalesce(s.notifications_enabled, true);

  return new;
exception
  when others then
    -- La publicación de la versión no debe fallar porque una notificación
    -- no se pueda repartir.
    raise warning 'No se pudo notificar la versión %: %', new.version, sqlerrm;
    return new;
end;
$$;

comment on function public.notify_new_app_version() is
  'Actualiza la versión actual y avisa a las cuentas al publicar una versión estable.';

revoke all on function public.notify_new_app_version() from public;

drop trigger if exists app_versions_notify_insert on public.app_versions;
create trigger app_versions_notify_insert
  after insert on public.app_versions
  for each row
  when (new.is_stable)
  execute function public.notify_new_app_version();

drop trigger if exists app_versions_notify_publish on public.app_versions;
create trigger app_versions_notify_publish
  after update of is_stable on public.app_versions
  for each row
  when (new.is_stable and old.is_stable is distinct from new.is_stable)
  execute function public.notify_new_app_version();
