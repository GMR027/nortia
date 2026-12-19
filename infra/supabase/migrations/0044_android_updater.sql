-- 0044 · Actualizador interno de Android
-- En simple: aquí guardamos el APK firmado de cada versión Android, su huella
-- SHA-256 y el umbral mínimo de versionCode. El bucket app-releases es público
-- para lectura; solo el service_role (script de publicación) puede escribir.

-- ─────────────────────────────────────────────────────────────
-- Metadata Android por versión
-- ─────────────────────────────────────────────────────────────

alter table public.app_versions
  add column if not exists android_version_code integer,
  add column if not exists android_apk_path text,
  add column if not exists android_apk_sha256 text,
  add column if not exists android_apk_size_bytes bigint;

comment on column public.app_versions.android_version_code is
  'versionCode Android (entero monótono) asociado a la versión.';
comment on column public.app_versions.android_apk_path is
  'Ruta del APK firmado dentro del bucket app-releases.';
comment on column public.app_versions.android_apk_sha256 is
  'SHA-256 en minúsculas del APK publicado.';
comment on column public.app_versions.android_apk_size_bytes is
  'Tamaño exacto del APK en bytes.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'app_versions_android_release_check'
      and conrelid = 'public.app_versions'::regclass
  ) then
    alter table public.app_versions
      add constraint app_versions_android_release_check check (
        (
          android_version_code is null
          and android_apk_path is null
          and android_apk_sha256 is null
          and android_apk_size_bytes is null
        )
        or (
          android_version_code is not null
          and android_version_code > 0
          and android_apk_path is not null
          and length(android_apk_path) between 1 and 512
          and android_apk_path !~ '(^|/)\.\.(/|$)'
          and android_apk_sha256 is not null
          and android_apk_sha256 ~ '^[0-9a-f]{64}$'
          and android_apk_size_bytes is not null
          and android_apk_size_bytes > 0
        )
      );
  end if;
end
$$;

create unique index if not exists app_versions_android_version_code_key
  on public.app_versions (android_version_code)
  where android_version_code is not null;

-- ─────────────────────────────────────────────────────────────
-- Bucket público de APK
-- ─────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'app-releases',
  'app-releases',
  true,
  157286400,
  array['application/vnd.android.package-archive', 'application/octet-stream']
)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types,
    updated_at = now();

drop policy if exists "nortia_app_releases_public_read" on storage.objects;
create policy "nortia_app_releases_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'app-releases');

-- ─────────────────────────────────────────────────────────────
-- Umbral mínimo de versión Android
-- ─────────────────────────────────────────────────────────────

insert into public.global_settings (key, value, description, is_public)
values (
  'min_supported_android_version_code',
  '2'::jsonb,
  'versionCode mínimo de Android que puede seguir usando la app sin actualizar.',
  true
)
on conflict (key) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Avisos de versión con metadata Android y sin duplicados
-- ─────────────────────────────────────────────────────────────

create or replace function public.notify_new_app_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  android_release boolean;
begin
  if not new.is_stable then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.is_stable is not distinct from new.is_stable
      and old.android_version_code is not distinct from new.android_version_code
      and old.android_apk_path is not distinct from new.android_apk_path
      and old.android_apk_sha256 is not distinct from new.android_apk_sha256
      and old.android_apk_size_bytes is not distinct from new.android_apk_size_bytes then
      return new;
    end if;
  end if;

  update public.global_settings
  set value = to_jsonb(new.version)
  where key = 'current_version';

  android_release :=
    new.android_version_code is not null
    and new.android_apk_path is not null;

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
    case
      when android_release then
        'Nortia ' || new.version || ' para Android ya está disponible'
      else
        'Nortia ' || new.version || ' ya está disponible'
    end,
    case
      when android_release then
        'Nortia ' || new.version || ' for Android is now available'
      else
        'Nortia ' || new.version || ' is available'
    end,
    case
      when android_release then
        'Descarga la nueva versión de la app Android desde Nortia.'
      else
        'Hay una versión nueva. Mira las novedades y actualiza cuando puedas.'
    end,
    case
      when android_release then
        'Download the new Android app version from Nortia.'
      else
        'A new version is available. See what is new and update when you can.'
    end,
    jsonb_build_object('version_id', new.id, 'version', new.version)
      || case
        when android_release then jsonb_build_object(
          'platform', 'android',
          'action', 'update_android',
          'version_code', new.android_version_code,
          'apk_path', new.android_apk_path,
          'apk_sha256', new.android_apk_sha256,
          'apk_size_bytes', new.android_apk_size_bytes
        )
        else '{}'::jsonb
      end,
    '/whats-new?version=' || new.id
  from auth.users u
  left join public.user_settings s on s.user_id = u.id
  where coalesce(s.notifications_enabled, true);

  return new;
exception
  when others then
    raise warning 'No se pudo notificar la versión %: %', new.version, sqlerrm;
    return new;
end;
$$;

comment on function public.notify_new_app_version() is
  'Actualiza la versión actual y avisa a las cuentas al publicar una versión estable o un APK Android.';

revoke all on function public.notify_new_app_version() from public;

drop trigger if exists app_versions_notify_insert on public.app_versions;
drop trigger if exists app_versions_notify_publish on public.app_versions;
create trigger app_versions_notify_publish
  after insert or update on public.app_versions
  for each row
  execute function public.notify_new_app_version();
