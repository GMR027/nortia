-- 0010 · Onboarding
-- En simple: guardamos cuándo terminó el tutorial inicial cada persona.

alter table public.profiles
  add column if not exists onboarded_at timestamptz;

comment on column public.profiles.onboarded_at is
  'Cuándo completó el onboarding inicial; null si todavía no lo hizo.';
