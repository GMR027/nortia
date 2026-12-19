-- 0020 · Vista de maniobra configurable
-- En simple: aquí guardamos cómo quiere ver las maniobras complejas cada persona.

alter table public.user_settings
  add column if not exists junction_view_mode text not null default 'split',
  add column if not exists junction_view_layout text not null default 'auto',
  add column if not exists junction_view_trigger text not null default 'all_maneuvers',
  add column if not exists junction_view_distance_m integer not null default 200,
  add column if not exists junction_view_duration text not null default 'until_passed';

comment on column public.user_settings.junction_view_mode is
  'Presentación de la vista de maniobra: split, fullscreen u off.';

comment on column public.user_settings.junction_view_layout is
  'Distribución de la vista dividida: top_bottom, side_by_side o auto.';

comment on column public.user_settings.junction_view_trigger is
  'Cuándo aparece la vista: all_maneuvers, complex_only o manual.';

comment on column public.user_settings.junction_view_distance_m is
  'Antelación en metros con la que aparece la vista de maniobra (100–1000).';

comment on column public.user_settings.junction_view_duration is
  'Duración de la vista: until_passed, 3s o 5s.';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_junction_view_mode_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_junction_view_mode_check
      check (junction_view_mode in ('split', 'fullscreen', 'off'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_junction_view_layout_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_junction_view_layout_check
      check (junction_view_layout in ('top_bottom', 'side_by_side', 'auto'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_junction_view_trigger_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_junction_view_trigger_check
      check (junction_view_trigger in ('all_maneuvers', 'complex_only', 'manual'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_junction_view_distance_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_junction_view_distance_check
      check (junction_view_distance_m between 100 and 1000);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_junction_view_duration_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_junction_view_duration_check
      check (junction_view_duration in ('until_passed', '3s', '5s'));
  end if;
end
$$;
