-- Relleno para cuentas de Auth que ya existían antes de las migraciones.
-- En simple: si ya había usuarios, les creamos su perfil y preferencias.
-- Es seguro ejecutarlo varias veces.

insert into public.profiles (id, display_name)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(u.email, ''), '@', 1)
  )
from auth.users u
on conflict (id) do nothing;

insert into public.user_settings (user_id, locale)
select
  u.id,
  case
    when lower(coalesce(u.raw_user_meta_data ->> 'locale', '')) like 'en%'
      then 'en'::public.app_locale
    else 'es'::public.app_locale
  end
from auth.users u
on conflict (user_id) do nothing;

insert into public.notification_preferences (user_id)
select u.id
from auth.users u
on conflict (user_id) do nothing;
