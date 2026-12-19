-- 0045 · Evita avisos duplicados al republicar una versión Android
-- En simple: si una versión ya generó su aviso de actualización para una
-- cuenta, volver a subir o corregir el APK de esa misma versión no crea otro
-- aviso. Solo se notifica una vez por cuenta, versión y tipo de aviso.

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
  where coalesce(s.notifications_enabled, true)
    and not exists (
      select 1
      from public.notifications n
      where n.user_id = u.id
        and n.data->>'version_id' = new.id::text
        and coalesce(n.data->>'action', '') = case
          when android_release then 'update_android'
          else ''
        end
    );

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


comment on function public.notify_new_app_version() is
  'Actualiza la versión actual y avisa una sola vez por cuenta al publicar una versión estable o su APK Android.';

revoke all on function public.notify_new_app_version() from public;
