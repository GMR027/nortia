-- 0033 · Dashboard de administración
-- En simple: preparamos los datos que necesita el panel, los permisos de
-- super-admin y las funciones seguras para listar y cambiar cuentas.

alter table public.profiles
  add column if not exists is_premium boolean not null default false;

alter table public.profiles
  add column if not exists is_admin boolean generated always as (
    role in ('admin'::public.user_role, 'super_admin'::public.user_role)
  ) stored;

comment on column public.profiles.is_premium is
  'Si la cuenta tiene el plan Premium.';

comment on column public.profiles.is_admin is
  'Derivado de role: true para admin y super_admin.';

-- El admin más antiguo pasa a super-admin para poder gestionar roles.
update public.profiles
set role = 'super_admin'::public.user_role
where id = (
  select id
  from public.profiles
  where role = 'admin'::public.user_role
  order by created_at asc
  limit 1
)
and not exists (
  select 1
  from public.profiles
  where role = 'super_admin'::public.user_role
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin'::public.user_role, 'super_admin'::public.user_role)
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'super_admin'::public.user_role
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_super_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_super_admin() to authenticated, service_role;

-- Los cambios de rol solo entran por la función del panel (security definer)
-- o por service_role. Así nadie puede saltarse la auditoría con un PATCH.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
  then
    raise exception 'Solo el panel puede cambiar roles.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before update of role on public.profiles
  for each row execute function public.protect_profile_role();

-- Premium también es un campo sensible: la cuenta no puede activárselo sola.
create or replace function public.protect_profile_premium()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_premium is distinct from old.is_premium
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
  then
    raise exception 'Solo el panel puede cambiar Premium.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_premium on public.profiles;
create trigger profiles_protect_premium
  before update of is_premium on public.profiles
  for each row execute function public.protect_profile_premium();

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para ver el panel.';
  end if;

  return jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'active_7d', (
      select count(*)
      from auth.users
      where last_sign_in_at >= now() - interval '7 days'
    ),
    'places', (select count(*) from public.saved_places),
    'photos', (
      select count(*)
      from public.photos
      where deleted_at is null
    ),
    'tracks', (select count(*) from public.tracks),
    'open_tickets', (
      select count(*)
      from public.support_tickets
      where status = 'open'
    )
  );
end;
$$;

create or replace function public.admin_users(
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
  last_sign_in_at timestamptz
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
    u.last_sign_in_at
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

create or replace function public.admin_set_premium(
  p_user_id uuid,
  p_value boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para cambiar cuentas.';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'La cuenta no existe.';
  end if;

  update public.profiles
  set is_premium = p_value
  where id = p_user_id;

  insert into public.admin_audit_log (
    admin_id,
    admin_email,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    nullif(auth.jwt() ->> 'email', ''),
    'user_premium_toggled',
    'user',
    p_user_id::text,
    jsonb_build_object('premium', p_value)
  );

  return p_value;
end;
$$;

create or replace function public.admin_set_role(
  p_user_id uuid,
  p_role public.user_role
)
returns public.user_role
language plpgsql
security definer
set search_path = public
as $$
declare
  v_previous public.user_role;
begin
  if not public.is_super_admin() then
    raise exception 'Solo un super-admin puede cambiar roles.';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'No puedes cambiar tu propio rol.';
  end if;

  if p_role not in ('user'::public.user_role, 'admin'::public.user_role) then
    raise exception 'Solo se puede asignar user o admin desde el panel.';
  end if;

  select role
  into v_previous
  from public.profiles
  where id = p_user_id;

  if v_previous is null then
    raise exception 'La cuenta no existe.';
  end if;

  if v_previous = 'super_admin'::public.user_role then
    raise exception 'No puedes cambiar el rol de otro super-admin.';
  end if;

  update public.profiles
  set role = p_role
  where id = p_user_id;

  insert into public.admin_audit_log (
    admin_id,
    admin_email,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    nullif(auth.jwt() ->> 'email', ''),
    'user_role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('previous', v_previous, 'role', p_role)
  );

  return p_role;
end;
$$;

create index if not exists admin_audit_log_action_created_idx
  on public.admin_audit_log (action, created_at desc);

revoke all on function public.admin_overview() from public;
revoke all on function public.admin_users(text, integer, integer) from public;
revoke all on function public.admin_user_detail(uuid) from public;
revoke all on function public.admin_set_premium(uuid, boolean) from public;
revoke all on function public.admin_set_role(uuid, public.user_role) from public;

grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_users(text, integer, integer) to authenticated;
grant execute on function public.admin_user_detail(uuid) to authenticated;
grant execute on function public.admin_set_premium(uuid, boolean) to authenticated;
grant execute on function public.admin_set_role(uuid, public.user_role) to authenticated;
