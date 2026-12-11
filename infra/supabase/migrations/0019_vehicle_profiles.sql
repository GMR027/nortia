-- 0019 · Perfiles de vehículo
-- En simple: aquí guardamos las medidas del camión y la autonomía del ebici.

alter table public.user_settings
  add column if not exists vehicle_profile jsonb not null default '{}'::jsonb;

comment on column public.user_settings.vehicle_profile is
  'Perfil privado de camión ({heightM, weightT, widthM, lengthM}) y ebici ({rangeKm}).';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_vehicle_profile_object'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_vehicle_profile_object
      check (jsonb_typeof(vehicle_profile) = 'object');
  end if;
end
$$;
