-- 0013 · Preferencias del mapa
-- En simple: recordamos el estilo, el relieve y si la persona prefiere 3D.

do $$
begin
  create type public.map_style as enum ('mercedes', 'dark', 'satellite');
exception
  when duplicate_object then null;
end $$;

alter table public.user_settings
  add column if not exists map_style public.map_style not null default 'mercedes',
  add column if not exists map_hillshade boolean not null default false,
  add column if not exists map_3d boolean not null default false;

comment on column public.user_settings.map_style is
  'Estilo visual elegido para el mapa: Mercedes, noche o satélite.';

comment on column public.user_settings.map_hillshade is
  'Muestra el relieve y las sombras del terreno.';

comment on column public.user_settings.map_3d is
  'Preferencia de vista inclinada en 3D.';
