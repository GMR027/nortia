-- 0021 · Marcador de posición personalizable
-- En simple: aquí guardamos el icono, el ancla, el tamaño y la rotación del marcador.

do $$
begin
  create type public.marker_preset as enum (
    'arrow_red',
    'car_top',
    'suv_top',
    'moto_top',
    'bike_top',
    'truck_top',
    'pedestrian',
    'custom_png'
  );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.marker_anchor as enum ('center', 'top', 'bottom');
exception
  when duplicate_object then null;
end $$;

alter table public.user_settings
  add column if not exists marker_preset public.marker_preset not null default 'arrow_red',
  add column if not exists marker_custom_path text,
  add column if not exists marker_anchor public.marker_anchor not null default 'center',
  add column if not exists marker_scale numeric(3, 2) not null default 1.00,
  add column if not exists marker_rotation boolean not null default true;

comment on column public.user_settings.marker_preset is
  'Icono del marcador: flecha, vehículos, peatón o PNG personalizado.';

comment on column public.user_settings.marker_custom_path is
  'Ruta privada del PNG/WebP en el bucket markers; puede ser nula.';

comment on column public.user_settings.marker_anchor is
  'Punto del icono que coincide con la ubicación: center, top o bottom.';

comment on column public.user_settings.marker_scale is
  'Tamaño visual del marcador, entre 0.6 y 1.6.';

comment on column public.user_settings.marker_rotation is
  'Si está activo, el marcador gira con el rumbo durante la navegación.';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_marker_scale_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_marker_scale_check
      check (marker_scale between 0.6 and 1.6);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_marker_custom_path_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_marker_custom_path_check
      check (
        marker_custom_path is null
        or (
          length(marker_custom_path) between 1 and 512
          and marker_custom_path !~ '(^|/)\.\.(/|$)'
        )
      );
  end if;
end
$$;
