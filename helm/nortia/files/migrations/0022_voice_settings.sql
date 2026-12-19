-- 0022 · Voz natural
-- En simple: aquí guardamos la voz, el volumen y la velocidad de las indicaciones.

do $$
begin
  create type public.voice_locale as enum ('es_MX', 'es_ES', 'en_US');
exception
  when duplicate_object then null;
end $$;

alter table public.user_settings
  add column if not exists voice_locale public.voice_locale not null default 'es_MX',
  add column if not exists voice_volume numeric(3, 2) not null default 0.90,
  add column if not exists voice_rate numeric(3, 2) not null default 1.00;

comment on column public.user_settings.voice_locale is
  'Voz preferida para las indicaciones: es_MX, es_ES o en_US.';

comment on column public.user_settings.voice_volume is
  'Volumen de la voz entre 0 y 1.';

comment on column public.user_settings.voice_rate is
  'Velocidad de la voz entre 0.7 y 1.3.';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_voice_volume_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_voice_volume_check
      check (voice_volume between 0 and 1);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_voice_rate_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_voice_rate_check
      check (voice_rate between 0.7 and 1.3);
  end if;
end
$$;
