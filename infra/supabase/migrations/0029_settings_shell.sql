-- 0029 · Ajustes: accesibilidad, privacidad y visibilidad del perfil
-- En simple: guardamos las preferencias nuevas del shell de Ajustes y
-- conservamos lo que ya habían elegido las cuentas existentes.

do $$
begin
  if not exists (
    select 1
    from pg_type
    where typname = 'profile_visibility'
      and typnamespace = 'public'::regnamespace
  ) then
    create type public.profile_visibility as enum ('private', 'public');
  end if;
end
$$;

alter table public.user_settings
  add column if not exists a11y_text_large boolean not null default false,
  add column if not exists a11y_high_contrast boolean not null default false,
  add column if not exists a11y_reduce_motion boolean not null default false,
  add column if not exists location_consent boolean not null default true;

-- Las columnas antiguas eran solo un borrador y ningún código las aplicaba.
-- Pasamos su valor a los campos nuevos antes de retirarlas.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'text_size'
  ) then
    update public.user_settings
    set a11y_text_large = (text_size = 'large')
    where a11y_text_large = false;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'high_contrast'
  ) then
    update public.user_settings
    set a11y_high_contrast = high_contrast
    where a11y_high_contrast = false;
  end if;
end
$$;

alter table public.user_settings
  drop column if exists text_size,
  drop column if exists high_contrast;

comment on column public.user_settings.a11y_text_large is
  'Si el texto de toda la app se muestra más grande.';

comment on column public.user_settings.a11y_high_contrast is
  'Si se aplica el tema de alto contraste.';

comment on column public.user_settings.a11y_reduce_motion is
  'Si se reducen animaciones y transiciones.';

comment on column public.user_settings.location_consent is
  'Si la persona permite usar su ubicación para navegar y grabar recorridos.';

alter table public.profiles
  add column if not exists profile_visibility public.profile_visibility
    not null default 'private';

comment on column public.profiles.profile_visibility is
  'Si el perfil puede mostrarse a otras personas: private o public.';
