-- 0037 · Soporte para las personas
-- En simple: formulario de soporte, número de ticket, adjuntos privados y
-- lectura segura de las respuestas del equipo.

-- ─────────────────────────────────────────────────────────────
-- Número legible y adjunto
-- ─────────────────────────────────────────────────────────────

create sequence if not exists public.support_tickets_number_seq;

alter table public.support_tickets
  add column if not exists ticket_number bigint,
  add column if not exists attachment_bucket text,
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime_type text,
  add column if not exists attachment_size_bytes bigint;

update public.support_tickets
set ticket_number = nextval('public.support_tickets_number_seq')
where ticket_number is null;

alter table public.support_tickets
  alter column ticket_number set default nextval('public.support_tickets_number_seq'),
  alter column ticket_number set not null;

alter sequence public.support_tickets_number_seq
  owned by public.support_tickets.ticket_number;

create unique index if not exists support_tickets_number_idx
  on public.support_tickets (ticket_number);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'support_tickets_attachment_check'
      and conrelid = 'public.support_tickets'::regclass
  ) then
    alter table public.support_tickets
      add constraint support_tickets_attachment_check check (
        (
          attachment_path is null
          and attachment_bucket is null
          and attachment_name is null
          and attachment_mime_type is null
          and attachment_size_bytes is null
        )
        or (
          attachment_bucket = '_support'
          and attachment_path is not null
          and attachment_name is not null
          and attachment_mime_type in (
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf',
            'text/plain'
          )
          and attachment_size_bytes between 1 and 10485760
        )
      );
  end if;
end
$$;

comment on column public.support_tickets.ticket_number is
  'Número secuencial legible que se muestra a la persona.';
comment on column public.support_tickets.attachment_path is
  'Ruta del adjunto dentro del bucket privado _support.';

-- La bandeja de admin y el listado del dueño necesitan estos metadatos.
grant select (
  ticket_number,
  attachment_bucket,
  attachment_path,
  attachment_name,
  attachment_mime_type,
  attachment_size_bytes
) on public.support_tickets to authenticated;

-- El formulario web solo puede escribir mediante la función segura.
revoke insert, update, delete on public.support_tickets from authenticated, anon;

-- ─────────────────────────────────────────────────────────────
-- Bucket privado de adjuntos
-- ─────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  '_support',
  '_support',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types,
  updated_at = now();

drop policy if exists "nortia_support_owner_select" on storage.objects;
create policy "nortia_support_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = '_support'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_support_admin_select" on storage.objects;
create policy "nortia_support_admin_select" on storage.objects
  for select to authenticated
  using (bucket_id = '_support' and public.is_admin());

drop policy if exists "nortia_support_owner_insert" on storage.objects;
create policy "nortia_support_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = '_support'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_support_owner_update" on storage.objects;
create policy "nortia_support_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = '_support'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = '_support'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_support_owner_delete" on storage.objects;
create policy "nortia_support_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = '_support'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_support_admin_delete" on storage.objects;
create policy "nortia_support_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = '_support' and public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Crear ticket
-- ─────────────────────────────────────────────────────────────

create or replace function public.support_create_ticket(
  p_subject text,
  p_message text,
  p_category public.ticket_category default 'other',
  p_attachment_bucket text default null,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime_type text default null,
  p_attachment_size_bytes bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_subject text := nullif(trim(coalesce(p_subject, '')), '');
  v_message text := nullif(trim(coalesce(p_message, '')), '');
  v_bucket text := nullif(trim(coalesce(p_attachment_bucket, '')), '');
  v_path text := nullif(trim(coalesce(p_attachment_path, '')), '');
  v_name text := nullif(trim(coalesce(p_attachment_name, '')), '');
  v_ticket public.support_tickets%rowtype;
begin
  if v_user is null then
    raise exception 'Tienes que iniciar sesión para crear un ticket.';
  end if;

  if v_subject is null or length(v_subject) < 3 or length(v_subject) > 120 then
    raise exception 'El asunto debe tener entre 3 y 120 caracteres.';
  end if;

  if v_message is null or length(v_message) > 2000 then
    raise exception 'El mensaje debe tener entre 1 y 2000 caracteres.';
  end if;

  if p_category not in (
    'bug'::public.ticket_category,
    'feature'::public.ticket_category,
    'account'::public.ticket_category,
    'map'::public.ticket_category,
    'other'::public.ticket_category
  ) then
    raise exception 'La categoría no es válida.';
  end if;

  if v_path is null then
    if p_attachment_bucket is not null
       or p_attachment_name is not null
       or p_attachment_mime_type is not null
       or p_attachment_size_bytes is not null then
      raise exception 'El adjunto está incompleto.';
    end if;
  else
    if v_bucket is distinct from '_support' then
      raise exception 'El bucket del adjunto no es válido.';
    end if;

    if left(v_path, length(v_user::text) + 1) <> v_user::text || '/' then
      raise exception 'El adjunto debe estar en tu carpeta.';
    end if;

    if p_attachment_size_bytes is null
       or p_attachment_size_bytes < 1
       or p_attachment_size_bytes > 10485760 then
      raise exception 'El adjunto debe pesar entre 1 byte y 10 MB.';
    end if;

    if p_attachment_mime_type is null
       or p_attachment_mime_type not in (
         'image/jpeg',
         'image/png',
         'image/webp',
         'application/pdf',
         'text/plain'
       ) then
      raise exception 'El tipo de adjunto no es válido.';
    end if;

    if v_name is null or length(v_name) > 180 then
      raise exception 'El nombre del adjunto no es válido.';
    end if;
  end if;

  insert into public.support_tickets (
    user_id,
    subject,
    description,
    category,
    priority,
    status,
    attachment_bucket,
    attachment_path,
    attachment_name,
    attachment_mime_type,
    attachment_size_bytes
  )
  values (
    v_user,
    v_subject,
    v_message,
    p_category,
    'normal',
    'open',
    case when v_path is null then null else '_support' end,
    v_path,
    case when v_path is null then null else v_name end,
    case when v_path is null then null else p_attachment_mime_type end,
    case when v_path is null then null else p_attachment_size_bytes end
  )
  returning * into v_ticket;

  return jsonb_build_object(
    'id', v_ticket.id,
    'ticket_number', v_ticket.ticket_number,
    'subject', v_ticket.subject,
    'status', v_ticket.status,
    'attachment_name', v_ticket.attachment_name
  );
end;
$$;

revoke all on function public.support_create_ticket(text, text, public.ticket_category, text, text, text, text, bigint) from public;
grant execute on function public.support_create_ticket(text, text, public.ticket_category, text, text, text, text, bigint) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Mis tickets (incluye la respuesta visible del equipo)
-- ─────────────────────────────────────────────────────────────

create or replace function public.support_my_tickets()
returns table (
  id uuid,
  ticket_number bigint,
  subject text,
  description text,
  category public.ticket_category,
  status public.ticket_status,
  admin_notes text,
  admin_notes_at timestamptz,
  attachment_bucket text,
  attachment_path text,
  attachment_name text,
  attachment_mime_type text,
  attachment_size_bytes bigint,
  created_at timestamptz,
  updated_at timestamptz,
  closed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;

  return query
  select
    t.id,
    t.ticket_number,
    t.subject,
    t.description,
    t.category,
    t.status,
    t.admin_notes,
    t.admin_notes_at,
    t.attachment_bucket,
    t.attachment_path,
    t.attachment_name,
    t.attachment_mime_type,
    t.attachment_size_bytes,
    t.created_at,
    t.updated_at,
    t.closed_at
  from public.support_tickets t
  where t.user_id = auth.uid()
  order by t.created_at desc;
end;
$$;

revoke all on function public.support_my_tickets() from public;
grant execute on function public.support_my_tickets() to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Aviso al resolver o cerrar
-- ─────────────────────────────────────────────────────────────

create or replace function public.admin_set_ticket_status(
  p_ticket_id uuid,
  p_status public.ticket_status
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.support_tickets%rowtype;
  v_previous public.ticket_status;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para cambiar tickets.';
  end if;

  select status
  into v_previous
  from public.support_tickets
  where id = p_ticket_id;

  if v_previous is null then
    raise exception 'El ticket no existe.';
  end if;

  update public.support_tickets
  set status = p_status,
      closed_at = case
        when p_status = 'closed'::public.ticket_status then coalesce(closed_at, now())
        else null
      end,
      updated_at = now()
  where id = p_ticket_id
  returning * into v_ticket;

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
    'ticket_status_changed',
    'support_ticket',
    p_ticket_id::text,
    jsonb_build_object('previous', v_previous, 'status', p_status)
  );

  if p_status in ('resolved'::public.ticket_status, 'closed'::public.ticket_status)
     and v_previous is distinct from p_status then
    insert into public.notifications (
      user_id,
      type,
      category,
      title_es,
      title_en,
      body_es,
      body_en,
      data,
      link_url
    )
    values (
      v_ticket.user_id,
      'support',
      'system',
      'Tu ticket #' || lpad(v_ticket.ticket_number::text, 6, '0') || ' está ' ||
        case when p_status = 'resolved' then 'resuelto' else 'cerrado' end,
      'Your ticket #' || lpad(v_ticket.ticket_number::text, 6, '0') || ' is ' ||
        case when p_status = 'resolved' then 'resolved' else 'closed' end,
      'Puedes leer la respuesta del equipo en Soporte.',
      'You can read the team response in Support.',
      jsonb_build_object(
        'ticket_id', v_ticket.id,
        'ticket_number', v_ticket.ticket_number
      ),
      '/support/tickets?ticket=' || v_ticket.id
    );
  end if;

  return to_jsonb(v_ticket);
end;
$$;

revoke all on function public.admin_set_ticket_status(uuid, public.ticket_status) from public;
grant execute on function public.admin_set_ticket_status(uuid, public.ticket_status) to authenticated;
