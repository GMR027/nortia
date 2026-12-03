-- 0011 · Seguridad de la cuenta
-- En simple: guardamos el método de protección en dos pasos y permitimos
-- que cada persona vea sus sesiones abiertas sin exponer las de otras.

-- ─────────────────────────────────────────────────────────────
-- Método de protección en dos pasos
-- ─────────────────────────────────────────────────────────────

do $$
begin
  create type public.two_factor_method as enum ('none', 'email', 'totp');
exception
  when duplicate_object then null;
end $$;

alter table public.user_settings
  add column if not exists two_factor_method public.two_factor_method
  not null default 'none';

comment on column public.user_settings.two_factor_method is
  'Método de protección en dos pasos elegido: ninguno, correo o app de autenticación.';

-- ─────────────────────────────────────────────────────────────
-- Sesiones de la persona
-- ─────────────────────────────────────────────────────────────

create or replace function public.list_my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_agent text,
  ip inet,
  aal text,
  is_current boolean
)
language sql
stable
security definer
set search_path = auth, public
as $$
  select
    s.id,
    s.created_at,
    s.updated_at,
    s.user_agent,
    s.ip,
    s.aal::text,
    s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  from auth.sessions s
  where s.user_id = auth.uid()
  order by s.updated_at desc nulls last;
$$;

comment on function public.list_my_sessions() is
  'Lista las sesiones de la persona autenticada; nunca devuelve tokens.';

revoke all on function public.list_my_sessions() from public;
grant execute on function public.list_my_sessions() to authenticated;
