-- Perfiles de color del mapa (tokens guiados sobre Nortia Design y Noche).
-- Los invitados los guardan en su dispositivo; las cuentas los sincronizan aquí.

alter table public.user_settings
  add column if not exists map_color_profiles jsonb not null default '[]'::jsonb,
  add column if not exists map_color_profile_id text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_map_color_profiles_array'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_map_color_profiles_array
      check (jsonb_typeof(map_color_profiles) = 'array');
  end if;
end;
$$;

comment on column public.user_settings.map_color_profiles is
  'Perfiles de color del mapa guardados por la persona (JSON versionado con tokens de color).';

comment on column public.user_settings.map_color_profile_id is
  'Perfil de color activo; si es null se usa el estilo integrado de map_style.';
