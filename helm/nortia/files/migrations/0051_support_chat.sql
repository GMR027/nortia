-- 0051 · Soporte por mensajes
-- En simple: cada consulta es una conversación dentro de la app. La persona
-- escribe, el equipo recibe un aviso y contesta en el mismo hilo.

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  from_team boolean not null default false,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default clock_timestamp()
);

comment on table public.support_messages is
  'Mensajes de cada conversación de soporte, de la persona o del equipo.';

create index if not exists support_messages_ticket_idx
  on public.support_messages (ticket_id, created_at);
create index if not exists support_messages_sender_idx
  on public.support_messages (sender_id, created_at);

-- Hasta dónde leyó cada lado. La lectura del equipo es compartida.
create table if not exists public.support_reads (
  ticket_id uuid primary key references public.support_tickets (id) on delete cascade,
  person_read_at timestamptz,
  team_read_at timestamptz
);

comment on table public.support_reads is
  'Última lectura de la persona y del equipo en cada conversación.';

alter table public.support_messages enable row level security;
alter table public.support_reads enable row level security;

-- Solo se escribe con funciones. Quién del equipo contestó no se expone.
revoke all on public.support_messages from anon, authenticated;
revoke all on public.support_reads from anon, authenticated;
grant select (id, ticket_id, from_team, body, created_at)
  on public.support_messages to authenticated;
grant all on public.support_messages, public.support_reads to service_role;

drop policy if exists support_messages_select on public.support_messages;
create policy support_messages_select on public.support_messages
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id and t.user_id = (select auth.uid())
    )
  );

drop policy if exists mfa_required on public.support_messages;
create policy mfa_required on public.support_messages
  as restrictive for all to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));

-- ─────────────────────────────────────────────────────────────
-- Lo que ya existía pasa a ser conversación
-- ─────────────────────────────────────────────────────────────

insert into public.support_messages (ticket_id, sender_id, from_team, body, created_at)
select t.id, t.user_id, false, t.description, t.created_at
from public.support_tickets t
where length(trim(t.description)) > 0
  and not exists (
    select 1 from public.support_messages m where m.ticket_id = t.id
  );

insert into public.support_messages (ticket_id, sender_id, from_team, body, created_at)
select t.id, t.admin_notes_by, true, t.admin_notes,
       coalesce(t.admin_notes_at, t.updated_at)
from public.support_tickets t
where length(trim(coalesce(t.admin_notes, ''))) > 0
  and not exists (
    select 1 from public.support_messages m
    where m.ticket_id = t.id and m.from_team
  );

insert into public.support_reads (ticket_id, person_read_at, team_read_at)
select id, now(), now() from public.support_tickets
on conflict (ticket_id) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Avisos
-- ─────────────────────────────────────────────────────────────

create index if not exists notifications_support_ticket_idx
  on public.notifications ((data ->> 'ticket_id'))
  where type = 'support';

-- Una ráfaga de mensajes seguidos produce un solo aviso.
create or replace function public.support_notify(
  p_user_id uuid,
  p_ticket public.support_tickets,
  p_to_team boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_number text := '#' || lpad(p_ticket.ticket_number::text, 6, '0');
begin
  if exists (
    select 1 from public.notifications n
    where n.user_id = p_user_id
      and n.type = 'support'
      and n.data ->> 'ticket_id' = p_ticket.id::text
      and n.data ->> 'kind' = 'message'
      and n.read_at is null
      and n.created_at > now() - interval '5 minutes'
  ) then
    return;
  end if;

  insert into public.notifications (
    user_id, type, category, title_es, title_en, body_es, body_en, data, link_url
  )
  values (
    p_user_id,
    'support',
    'system',
    case when p_to_team then 'Nuevo mensaje de soporte ' || v_number
         else 'Soporte te respondió ' || v_number end,
    case when p_to_team then 'New support message ' || v_number
         else 'Support replied ' || v_number end,
    p_ticket.subject,
    p_ticket.subject,
    jsonb_build_object(
      'ticket_id', p_ticket.id,
      'ticket_number', p_ticket.ticket_number,
      'kind', 'message'
    ),
    case when p_to_team then '/support/inbox?ticket=' else '/support/tickets?ticket=' end
      || p_ticket.id
  );
end;
$$;

create or replace function public.support_notify_team(
  p_ticket public.support_tickets
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
begin
  for v_admin in
    select p.id from public.profiles p
    where p.role in ('admin'::public.user_role, 'super_admin'::public.user_role)
      and p.banned_at is null
      and p.id <> p_ticket.user_id
  loop
    perform public.support_notify(v_admin, p_ticket, true);
  end loop;
end;
$$;

-- El primer mensaje sale del propio ticket, lo cree quien lo cree.
create or replace function public.support_ticket_opened()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.support_reads (ticket_id, person_read_at)
  values (new.id, clock_timestamp())
  on conflict (ticket_id) do nothing;

  if length(trim(new.description)) > 0 then
    insert into public.support_messages (ticket_id, sender_id, from_team, body)
    values (new.id, new.user_id, false, new.description);
  end if;

  perform public.support_notify_team(new);
  return new;
end;
$$;

drop trigger if exists support_tickets_opened on public.support_tickets;
create trigger support_tickets_opened
  after insert on public.support_tickets
  for each row execute function public.support_ticket_opened();

-- Sin conversación, sus avisos llevarían a ninguna parte.
create or replace function public.support_ticket_removed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.notifications
  where type = 'support' and data ->> 'ticket_id' = old.id::text;
  return old;
end;
$$;

drop trigger if exists support_tickets_removed on public.support_tickets;
create trigger support_tickets_removed
  after delete on public.support_tickets
  for each row execute function public.support_ticket_removed();

-- ─────────────────────────────────────────────────────────────
-- Funciones de la app
-- ─────────────────────────────────────────────────────────────

-- Respuesta del equipo: la usan el panel y la bandeja de la app.
create or replace function public.admin_reply_ticket(p_ticket_id uuid, p_notes text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.support_tickets%rowtype;
  v_previous public.ticket_status;
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para responder tickets.';
  end if;

  if v_notes is null then
    raise exception 'La respuesta no puede estar vacía.';
  end if;

  if length(v_notes) > 4000 then
    raise exception 'La respuesta no puede superar 4000 caracteres.';
  end if;

  select * into v_ticket
  from public.support_tickets
  where id = p_ticket_id
  for update;

  if not found then
    raise exception 'El ticket no existe.';
  end if;

  if v_ticket.status = 'closed'::public.ticket_status then
    raise exception 'El ticket está cerrado.';
  end if;

  v_previous := v_ticket.status;

  update public.support_tickets
  set admin_notes = v_notes,
      admin_notes_by = auth.uid(),
      admin_notes_at = now(),
      status = 'in_progress'::public.ticket_status,
      updated_at = now()
  where id = p_ticket_id
  returning * into v_ticket;

  insert into public.support_messages (ticket_id, sender_id, from_team, body)
  values (p_ticket_id, auth.uid(), true, v_notes);

  insert into public.support_reads (ticket_id, team_read_at)
  values (p_ticket_id, clock_timestamp())
  on conflict (ticket_id) do update set team_read_at = excluded.team_read_at;

  perform public.support_notify(v_ticket.user_id, v_ticket, false);

  insert into public.admin_audit_log (
    admin_id, admin_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(),
    nullif(auth.jwt() ->> 'email', ''),
    'ticket_replied',
    'support_ticket',
    p_ticket_id::text,
    jsonb_build_object(
      'previous_status', v_previous,
      'status', 'in_progress',
      'notes', left(v_notes, 500)
    )
  );

  return to_jsonb(v_ticket);
end;
$$;

create or replace function public.support_send_message(p_ticket_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_ticket public.support_tickets%rowtype;
  v_body text := nullif(trim(coalesce(p_body, '')), '');
begin
  if v_user is null or not public.mfa_satisfied() then
    raise exception 'Tienes que iniciar sesión para escribir a soporte.';
  end if;

  select * into v_ticket
  from public.support_tickets
  where id = p_ticket_id
  for update;

  -- Quien no es parte no distingue entre "no existe" y "no es tuya".
  if not found or (v_ticket.user_id <> v_user and not public.is_admin()) then
    raise exception 'La conversación no existe.';
  end if;

  if v_ticket.user_id <> v_user then
    perform public.admin_reply_ticket(p_ticket_id, p_body);
    return;
  end if;

  if v_body is null or length(v_body) > 2000 then
    raise exception 'El mensaje debe tener entre 1 y 2000 caracteres.';
  end if;

  if v_ticket.status = 'closed'::public.ticket_status then
    raise exception 'La conversación está cerrada. Abre una nueva.';
  end if;

  if (
    select count(*) from public.support_messages
    where sender_id = v_user and created_at > now() - interval '10 minutes'
  ) >= 30 then
    raise exception 'Enviaste muchos mensajes seguidos. Espera unos minutos.';
  end if;

  insert into public.support_messages (ticket_id, sender_id, from_team, body)
  values (p_ticket_id, v_user, false, v_body);

  -- Escribir de nuevo reabre una consulta que se dio por resuelta.
  update public.support_tickets
  set status = case status
        when 'resolved'::public.ticket_status then 'open'::public.ticket_status
        when 'waiting_user'::public.ticket_status then 'in_progress'::public.ticket_status
        else status
      end
  where id = p_ticket_id
  returning * into v_ticket;

  insert into public.support_reads (ticket_id, person_read_at)
  values (p_ticket_id, clock_timestamp())
  on conflict (ticket_id) do update set person_read_at = excluded.person_read_at;

  perform public.support_notify_team(v_ticket);
end;
$$;

create or replace function public.support_mark_read(p_ticket_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner
  from public.support_tickets where id = p_ticket_id;

  if v_owner is null or auth.uid() is null or not public.mfa_satisfied() then
    return;
  end if;

  if v_owner = auth.uid() then
    insert into public.support_reads (ticket_id, person_read_at)
    values (p_ticket_id, clock_timestamp())
    on conflict (ticket_id) do update set person_read_at = excluded.person_read_at;
  elsif public.is_admin() then
    insert into public.support_reads (ticket_id, team_read_at)
    values (p_ticket_id, clock_timestamp())
    on conflict (ticket_id) do update set team_read_at = excluded.team_read_at;
  else
    return;
  end if;

  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and type = 'support'
    and data ->> 'ticket_id' = p_ticket_id::text
    and read_at is null;
end;
$$;

-- Conversaciones propias o, con p_team, las de todos para el equipo.
create or replace function public.support_inbox(p_team boolean default false)
returns table (
  id uuid,
  ticket_number bigint,
  subject text,
  category public.ticket_category,
  status public.ticket_status,
  person text,
  last_body text,
  last_from_team boolean,
  last_at timestamptz,
  unread boolean,
  attachment_bucket text,
  attachment_path text,
  attachment_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.mfa_satisfied() then
    return;
  end if;
  if p_team and not public.is_admin() then
    raise exception 'No tienes permiso para ver la bandeja.';
  end if;

  return query
  select
    t.id,
    t.ticket_number,
    t.subject,
    t.category,
    t.status,
    case when p_team
      then coalesce(p.username, p.display_name, left(t.user_id::text, 8))
    end,
    left(m.body, 200),
    coalesce(m.from_team, false),
    coalesce(m.created_at, t.created_at),
    coalesce(
      m.from_team is distinct from p_team
        and m.created_at > coalesce(
          case when p_team then r.team_read_at else r.person_read_at end,
          '-infinity'::timestamptz
        ),
      false
    ),
    t.attachment_bucket,
    t.attachment_path,
    t.attachment_name
  from public.support_tickets t
  left join public.profiles p on p.id = t.user_id
  left join public.support_reads r on r.ticket_id = t.id
  left join lateral (
    select sm.body, sm.from_team, sm.created_at
    from public.support_messages sm
    where sm.ticket_id = t.id
    order by sm.created_at desc
    limit 1
  ) m on true
  where p_team or t.user_id = auth.uid()
  order by coalesce(m.created_at, t.created_at) desc
  limit 200;
end;
$$;

revoke all on function public.support_notify(uuid, public.support_tickets, boolean) from public, anon, authenticated;
revoke all on function public.support_notify_team(public.support_tickets) from public, anon, authenticated;
revoke all on function public.support_ticket_opened() from public, anon, authenticated;
revoke all on function public.support_ticket_removed() from public, anon, authenticated;
revoke all on function public.support_send_message(uuid, text) from public, anon;
revoke all on function public.support_mark_read(uuid) from public, anon;
revoke all on function public.support_inbox(boolean) from public, anon;
grant execute on function public.support_send_message(uuid, text) to authenticated;
grant execute on function public.support_mark_read(uuid) to authenticated;
grant execute on function public.support_inbox(boolean) to authenticated;

-- El hilo abierto se actualiza solo.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'support_messages'
  ) then
    alter publication supabase_realtime add table public.support_messages;
  end if;
end;
$$;

-- La copia de datos personales incluye las conversaciones.
CREATE OR REPLACE FUNCTION public.export_user_data(target_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select jsonb_build_object(
    'exported_at', to_jsonb(now()),
    'profile', (
      select jsonb_build_object(
        'id', p.id,
        'display_name', p.display_name,
        'username', p.username,
        'avatar_url', p.avatar_url,
        'role', p.role,
        'onboarded_at', p.onboarded_at,
        'created_at', p.created_at,
        'updated_at', p.updated_at
      )
      from public.profiles p
      where p.id = target_user
    ),
    'settings', (
      select to_jsonb(s)
      from public.user_settings s
      where s.user_id = target_user
    ),
    'saved_places', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'description', p.description,
          'category_id', p.category_id,
          'latitude', p.latitude,
          'longitude', p.longitude,
          'address', p.address,
          'is_favorite', p.is_favorite,
          'tags', p.tags,
          'created_at', p.created_at,
          'updated_at', p.updated_at
        )
        order by p.created_at
      )
      from public.saved_places p
      where p.user_id = target_user
    ), '[]'::jsonb),
    'place_markers', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'slug', c.slug,
          'name', c.name_es,
          'icon', c.icon,
          'image_path', c.image_path,
          'created_at', c.created_at,
          'updated_at', c.updated_at
        )
        order by c.created_at
      )
      from public.poi_categories c
      where c.user_id = target_user
    ), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'place_id', p.place_id,
          'bucket_name', p.bucket_name,
          'object_path', p.object_path,
          'mime_type', p.mime_type,
          'size_bytes', p.size_bytes,
          'caption', p.caption,
          'taken_at', p.taken_at,
          'status', p.status,
          'visibility', p.visibility,
          'deleted_at', p.deleted_at,
          'created_at', p.created_at
        )
        order by p.created_at
      )
      from public.photos p
      where p.user_id = target_user
    ), '[]'::jsonb),
    'tracks', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'name', t.name,
          'mode', t.mode,
          'started_at', t.started_at,
          'ended_at', t.ended_at,
          'distance_m', t.distance_m,
          'duration_s', t.duration_s,
          'ascent_m', t.ascent_m,
          'elevation_profile', t.elevation_profile,
          'waypoints', t.waypoints,
          'path', case
            when t.path is null then null
            else extensions.st_asgeojson(t.path)::jsonb
          end,
          'created_at', t.created_at
        )
        order by t.started_at
      )
      from public.tracks t
      where t.user_id = target_user
    ), '[]'::jsonb),
    'legal_acceptances', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'accepted_at', a.accepted_at,
          'type', d.type,
          'version', d.version,
          'title_es', d.title_es,
          'title_en', d.title_en
        )
        order by a.accepted_at
      )
      from public.legal_acceptances a
      join public.legal_documents d on d.id = a.document_id
      where a.user_id = target_user
    ), '[]'::jsonb),
    'support', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'ticket_number', s.ticket_number,
          'subject', s.subject,
          'category', s.category,
          'status', s.status,
          'attachment_name', s.attachment_name,
          'created_at', s.created_at,
          'messages', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'from_team', m.from_team,
                'body', m.body,
                'created_at', m.created_at
              )
              order by m.created_at
            )
            from public.support_messages m
            where m.ticket_id = s.id
          ), '[]'::jsonb)
        )
        order by s.created_at
      )
      from public.support_tickets s
      where s.user_id = target_user
    ), '[]'::jsonb)
  );
$function$;
