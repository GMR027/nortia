-- 0035 · Baneo temporal y permanente
-- En simple: un admin puede suspender una cuenta durante un tiempo o para
-- siempre, con motivo y auditoría. GoTrue bloquea los nuevos inicios de sesión.

alter table public.profiles
  add column if not exists banned_at timestamptz,
  add column if not exists ban_expires_at timestamptz,
  add column if not exists ban_reason text,
  add column if not exists banned_by uuid references auth.users (id) on delete set null;

comment on column public.profiles.banned_at is
  'Cuándo se aplicó el baneo actual; nulo si la cuenta no está baneada.';
comment on column public.profiles.ban_expires_at is
  'Fin del baneo temporal; nulo junto a banned_at significa baneo permanente.';
comment on column public.profiles.ban_reason is
  'Motivo visible solo para el equipo de administración.';
comment on column public.profiles.banned_by is
  'Administrador que aplicó el baneo.';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_ban_dates_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_ban_dates_check
      check (ban_expires_at is null or banned_at is not null);
  end if;
end
$$;

create index if not exists profiles_banned_idx
  on public.profiles (banned_at, ban_expires_at)
  where banned_at is not null;

-- Los campos de baneo solo los cambia el Edge Function con service_role.
create or replace function public.protect_profile_ban()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.banned_at, new.ban_expires_at, new.ban_reason, new.banned_by)
     is distinct from
     (old.banned_at, old.ban_expires_at, old.ban_reason, old.banned_by)
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
  then
    raise exception 'Solo el panel puede cambiar el baneo.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_ban on public.profiles;
create trigger profiles_protect_ban
  before update of banned_at, ban_expires_at, ban_reason, banned_by
  on public.profiles
  for each row execute function public.protect_profile_ban();

-- La lista del panel necesita los campos de baneo. Cambia el tipo de retorno,
-- así que hay que recrear la función y volver a conceder permisos.
drop function if exists public.admin_users(text, integer, integer);

create function public.admin_users(
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  email text,
  username text,
  display_name text,
  is_premium boolean,
  role public.user_role,
  is_admin boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_at timestamptz,
  ban_expires_at timestamptz,
  ban_reason text,
  is_banned boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para ver usuarios.';
  end if;

  return query
  select
    u.id,
    u.email::text,
    p.username,
    p.display_name,
    coalesce(p.is_premium, false),
    coalesce(p.role, 'user'::public.user_role),
    coalesce(p.is_admin, false),
    u.created_at,
    u.last_sign_in_at,
    p.banned_at,
    p.ban_expires_at,
    p.ban_reason,
    coalesce(
      p.banned_at is not null
        and (p.ban_expires_at is null or p.ban_expires_at > now()),
      false
    )
  from auth.users u
  left join public.profiles p on p.id = u.id
  where v_search is null
     or u.email ilike '%' || v_search || '%'
     or p.username ilike '%' || v_search || '%'
     or p.display_name ilike '%' || v_search || '%'
  order by u.created_at desc
  limit v_limit
  offset v_offset;
end;
$$;

create or replace function public.admin_user_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para ver usuarios.';
  end if;

  select jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'display_name', p.display_name,
    'username', p.username,
    'role', p.role,
    'is_admin', p.is_admin,
    'is_premium', p.is_premium,
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'onboarded_at', p.onboarded_at,
    'banned_at', p.banned_at,
    'ban_expires_at', p.ban_expires_at,
    'ban_reason', p.ban_reason,
    'is_banned', coalesce(
      p.banned_at is not null
        and (p.ban_expires_at is null or p.ban_expires_at > now()),
      false
    ),
    'places', (
      select count(*) from public.saved_places
      where user_id = p_user_id
    ),
    'photos', (
      select count(*) from public.photos
      where user_id = p_user_id and deleted_at is null
    ),
    'tracks', (
      select count(*) from public.tracks
      where user_id = p_user_id
    ),
    'open_tickets', (
      select count(*) from public.support_tickets
      where user_id = p_user_id and status = 'open'
    )
  )
  into v_result
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = p_user_id;

  if v_result is null then
    raise exception 'La cuenta no existe.';
  end if;

  return v_result;
end;
$$;

revoke all on function public.admin_users(text, integer, integer) from public;
revoke all on function public.admin_user_detail(uuid) from public;

grant execute on function public.admin_users(text, integer, integer) to authenticated;
grant execute on function public.admin_user_detail(uuid) to authenticated;
