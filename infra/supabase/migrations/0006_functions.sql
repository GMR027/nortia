-- 0006 · Funciones de seguridad y administración
-- En simple: is_admin() dice si la persona es administradora; log_admin_action()
-- guarda un registro de lo que hizo.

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
      and role = 'admin'::public.user_role
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

create or replace function public.log_admin_action(
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_admin_email text := nullif(auth.jwt() ->> 'email', '');
  v_log_id uuid;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para registrar acciones de administración.';
  end if;

  insert into public.admin_audit_log (
    admin_id,
    admin_email,
    action,
    entity_type,
    entity_id,
    details,
    ip_address
  )
  values (
    v_admin_id,
    v_admin_email,
    p_action,
    p_entity_type,
    p_entity_id,
    coalesce(p_details, '{}'::jsonb),
    inet_client_addr()
  )
  returning id into v_log_id;

  return v_log_id;
end;
$$;

revoke all on function public.log_admin_action(text, text, text, jsonb) from public;
grant execute on function public.log_admin_action(text, text, text, jsonb) to authenticated, service_role;

-- Un usuario no puede ascenderse a admin por su cuenta.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
     and not public.is_admin()
  then
    raise exception 'No puedes cambiar tu rol.';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_role() from public;
grant execute on function public.protect_profile_role() to authenticated, service_role;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before update of role on public.profiles
  for each row execute function public.protect_profile_role();

-- Una persona puede editar su foto, pero no aprobarla ella misma.
create or replace function public.protect_photo_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status is distinct from old.status
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
     and not public.is_admin()
  then
    raise exception 'No puedes cambiar el estado de una foto.';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_photo_status() from public;
grant execute on function public.protect_photo_status() to authenticated, service_role;

drop trigger if exists photos_protect_status on public.photos;
create trigger photos_protect_status
  before update of status on public.photos
  for each row execute function public.protect_photo_status();
