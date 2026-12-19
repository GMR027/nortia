-- 0040 · Tamaño de los marcadores de lugares en el mapa
-- En simple: guarda qué tan grandes se dibujan los lugares guardados y los POI.

alter table public.user_settings
  add column if not exists map_marker_size numeric(3, 2) not null default 1.00;

comment on column public.user_settings.map_marker_size is
  'Tamaño visual de los marcadores de lugares en el mapa, entre 0.5 y 2.0.';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_map_marker_size_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_map_marker_size_check
      check (map_marker_size between 0.5 and 2.0);
  end if;
end
$$;
