-- 0043 · Automático como estilo por defecto
-- En simple: los mapas nuevos usarán Nortia Design de día y Noche por la tarde/noche.

alter table public.user_settings
  alter column map_style set default 'auto';

update public.user_settings
  set map_style = 'auto'
  where map_style = 'mercedes';

comment on column public.user_settings.map_style is
  'Estilo del mapa: auto (día/noche según la hora local), mercedes, dark o satellite.';
