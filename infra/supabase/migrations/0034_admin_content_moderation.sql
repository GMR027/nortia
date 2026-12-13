-- 0034 · Contenido, moderación y tickets
-- En simple: preparamos la administración del contenido, las decisiones sobre
-- fotos reportadas y la bandeja de soporte. Cada cambio queda auditado.

-- ─────────────────────────────────────────────────────────────
-- Respuesta interna de los tickets
-- ─────────────────────────────────────────────────────────────

alter table public.support_tickets
  add column if not exists admin_notes text,
  add column if not exists admin_notes_by uuid references auth.users (id) on delete set null,
  add column if not exists admin_notes_at timestamptz;

comment on column public.support_tickets.admin_notes is
  'Última respuesta interna del equipo. No se muestra a la persona del ticket.';
comment on column public.support_tickets.admin_notes_by is
  'Administrador que escribió la última respuesta interna.';
comment on column public.support_tickets.admin_notes_at is
  'Cuándo se escribió la última respuesta interna.';

create index if not exists support_tickets_admin_queue_idx
  on public.support_tickets (status, priority, created_at desc);
create index if not exists support_tickets_assigned_idx
  on public.support_tickets (assigned_to, status);

-- Las notas internas no se exponen al navegador de la persona del ticket.
revoke select on public.support_tickets from authenticated, anon;
grant select (
  id,
  user_id,
  subject,
  description,
  category,
  priority,
  status,
  assigned_to,
  created_at,
  updated_at,
  closed_at
) on public.support_tickets to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Detalle interno de tickets (incluye admin_notes)
-- ─────────────────────────────────────────────────────────────

create or replace function public.admin_ticket_detail(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ticket public.support_tickets%rowtype;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para ver tickets.';
  end if;

  select *
  into v_ticket
  from public.support_tickets
  where id = p_ticket_id;

  if v_ticket.id is null then
    raise exception 'El ticket no existe.';
  end if;

  return to_jsonb(v_ticket);
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Moderación de fotos y reportes
-- ─────────────────────────────────────────────────────────────

create or replace function public.admin_moderate_photo(
  p_photo_id uuid,
  p_status public.photo_status,
  p_note text default null
)
returns public.photo_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_previous public.photo_status;
  v_action text;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para moderar fotos.';
  end if;

  if p_status not in ('approved'::public.photo_status, 'rejected'::public.photo_status, 'hidden'::public.photo_status) then
    raise exception 'Solo se puede aprobar, rechazar u ocultar una foto.';
  end if;

  select status
  into v_previous
  from public.photos
  where id = p_photo_id;

  if v_previous is null then
    raise exception 'La foto no existe.';
  end if;

  update public.photos
  set status = p_status,
      updated_at = now()
  where id = p_photo_id;

  update public.photo_reports
  set status = case
        when p_status = 'approved'::public.photo_status
          then 'dismissed'::public.report_status
        else 'resolved'::public.report_status
      end,
      resolved_at = now(),
      resolved_by = auth.uid(),
      updated_at = now()
  where photo_id = p_photo_id
    and status in ('open'::public.report_status, 'reviewing'::public.report_status);

  v_action := case p_status
    when 'approved'::public.photo_status then 'photo_approved'
    when 'rejected'::public.photo_status then 'photo_rejected'
    else 'photo_hidden'
  end;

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
    v_action,
    'photo',
    p_photo_id::text,
    jsonb_build_object(
      'previous', v_previous,
      'status', p_status,
      'note', nullif(trim(coalesce(p_note, '')), '')
    )
  );

  return p_status;
end;
$$;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_resolution public.report_status
)
returns public.report_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.photo_reports%rowtype;
  v_open integer := 0;
  v_restored boolean := false;
  v_action text;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para resolver reportes.';
  end if;

  if p_resolution not in ('resolved'::public.report_status, 'dismissed'::public.report_status) then
    raise exception 'Solo se puede resolver o descartar un reporte.';
  end if;

  select *
  into v_report
  from public.photo_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'El reporte no existe.';
  end if;

  if v_report.status not in ('open'::public.report_status, 'reviewing'::public.report_status) then
    raise exception 'El reporte ya está cerrado.';
  end if;

  update public.photo_reports
  set status = p_resolution,
      resolved_at = now(),
      resolved_by = auth.uid(),
      updated_at = now()
  where id = p_report_id;

  if p_resolution = 'resolved'::public.report_status then
    update public.photo_reports
    set status = 'resolved'::public.report_status,
        resolved_at = now(),
        resolved_by = auth.uid(),
        updated_at = now()
    where photo_id = v_report.photo_id
      and id <> p_report_id
      and status in ('open'::public.report_status, 'reviewing'::public.report_status);

    update public.photos
    set status = 'rejected'::public.photo_status,
        updated_at = now()
    where id = v_report.photo_id
      and status <> 'rejected'::public.photo_status;

    v_action := 'photo_report_resolved';
  else
    select count(*)
    into v_open
    from public.photo_reports
    where photo_id = v_report.photo_id
      and status in ('open'::public.report_status, 'reviewing'::public.report_status);

    if v_open = 0 then
      update public.photos
      set status = 'approved'::public.photo_status,
          updated_at = now()
      where id = v_report.photo_id
        and status = 'flagged'::public.photo_status;

      v_restored := found;
    end if;

    v_action := 'photo_report_dismissed';
  end if;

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
    v_action,
    'photo_report',
    p_report_id::text,
    jsonb_build_object(
      'photo_id', v_report.photo_id,
      'resolution', p_resolution,
      'photo_restored', v_restored
    )
  );

  return p_resolution;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Tickets
-- ─────────────────────────────────────────────────────────────

create or replace function public.admin_reply_ticket(
  p_ticket_id uuid,
  p_notes text
)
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

  select *
  into v_ticket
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

create or replace function public.admin_assign_ticket(
  p_ticket_id uuid,
  p_admin_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.support_tickets%rowtype;
begin
  if not public.is_admin() then
    raise exception 'No tienes permiso para asignar tickets.';
  end if;

  if p_admin_id is not null and not exists (
    select 1
    from public.profiles
    where id = p_admin_id
      and is_admin
  ) then
    raise exception 'Solo se puede asignar a una cuenta administradora.';
  end if;

  update public.support_tickets
  set assigned_to = p_admin_id,
      updated_at = now()
  where id = p_ticket_id
  returning * into v_ticket;

  if v_ticket.id is null then
    raise exception 'El ticket no existe.';
  end if;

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
    'ticket_assigned',
    'support_ticket',
    p_ticket_id::text,
    jsonb_build_object('assigned_to', p_admin_id)
  );

  return to_jsonb(v_ticket);
end;
$$;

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

  return to_jsonb(v_ticket);
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Un solo documento legal activo por tipo
-- ─────────────────────────────────────────────────────────────

create or replace function public.deactivate_previous_legal_documents()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active then
    update public.legal_documents
    set is_active = false
    where type = new.type
      and id <> new.id
      and is_active;
  end if;

  return new;
end;
$$;

comment on function public.deactivate_previous_legal_documents() is
  'Mantiene una sola versión activa por tipo de documento legal.';

revoke all on function public.deactivate_previous_legal_documents() from public;

drop trigger if exists legal_documents_single_active on public.legal_documents;
create trigger legal_documents_single_active
  after insert or update of is_active, type on public.legal_documents
  for each row execute function public.deactivate_previous_legal_documents();

-- ─────────────────────────────────────────────────────────────
-- Auditoría del contenido
-- ─────────────────────────────────────────────────────────────

create or replace function public.audit_admin_content_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_entity text;
  v_entity_id uuid;
  v_details jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  v_entity_id := case when tg_op = 'DELETE' then old.id else new.id end;

  if tg_table_name = 'legal_documents' then
    v_entity := 'legal_document';
    v_action := case tg_op
      when 'INSERT' then 'legal_document_created'
      when 'UPDATE' then 'legal_document_updated'
      else 'legal_document_deleted'
    end;
    v_details := jsonb_build_object(
      'type', case when tg_op = 'DELETE' then old.type else new.type end,
      'version', case when tg_op = 'DELETE' then old.version else new.version end,
      'is_active', case when tg_op = 'DELETE' then old.is_active else new.is_active end,
      'requires_reacceptance', case when tg_op = 'DELETE' then old.requires_reacceptance else new.requires_reacceptance end
    );
  elsif tg_table_name = 'notices' then
    v_entity := 'notice';
    v_action := case tg_op
      when 'INSERT' then 'notice_created'
      when 'UPDATE' then 'notice_updated'
      else 'notice_deleted'
    end;
    v_details := jsonb_build_object(
      'title_es', case when tg_op = 'DELETE' then old.title_es else new.title_es end,
      'severity', case when tg_op = 'DELETE' then old.severity else new.severity end,
      'is_active', case when tg_op = 'DELETE' then old.is_active else new.is_active end
    );
  elsif tg_table_name = 'app_versions' then
    v_entity := 'app_version';
    if tg_op = 'DELETE' then
      v_action := 'app_version_deleted';
    elsif (tg_op = 'INSERT' and new.is_stable)
       or (tg_op = 'UPDATE' and new.is_stable and not old.is_stable) then
      v_action := 'app_version_published';
    else
      v_action := 'app_version_saved';
    end if;
    v_details := jsonb_build_object(
      'version', case when tg_op = 'DELETE' then old.version else new.version end,
      'is_stable', case when tg_op = 'DELETE' then old.is_stable else new.is_stable end
    );
  elsif tg_table_name = 'offline_regions' then
    v_entity := 'offline_region';
    v_action := case tg_op
      when 'INSERT' then 'offline_region_created'
      when 'UPDATE' then 'offline_region_updated'
      else 'offline_region_deleted'
    end;
    v_details := jsonb_build_object(
      'slug', case when tg_op = 'DELETE' then old.slug else new.slug end,
      'version', case when tg_op = 'DELETE' then old.version else new.version end,
      'is_active', case when tg_op = 'DELETE' then old.is_active else new.is_active end
    );
  else
    v_entity := 'poi_category';
    v_action := case tg_op
      when 'INSERT' then 'poi_category_created'
      when 'UPDATE' then 'poi_category_updated'
      else 'poi_category_deleted'
    end;
    v_details := jsonb_build_object(
      'slug', case when tg_op = 'DELETE' then old.slug else new.slug end,
      'is_active', case when tg_op = 'DELETE' then old.is_active else new.is_active end
    );
  end if;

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
    v_action,
    v_entity,
    v_entity_id::text,
    v_details
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

comment on function public.audit_admin_content_change() is
  'Registra en admin_audit_log los cambios de contenido hechos desde el panel.';

revoke all on function public.audit_admin_content_change() from public;

drop trigger if exists audit_legal_documents_admin on public.legal_documents;
create trigger audit_legal_documents_admin
  after insert or update or delete on public.legal_documents
  for each row execute function public.audit_admin_content_change();

drop trigger if exists audit_notices_admin on public.notices;
create trigger audit_notices_admin
  after insert or update or delete on public.notices
  for each row execute function public.audit_admin_content_change();

drop trigger if exists audit_app_versions_admin on public.app_versions;
create trigger audit_app_versions_admin
  after insert or update or delete on public.app_versions
  for each row execute function public.audit_admin_content_change();

drop trigger if exists audit_offline_regions_admin on public.offline_regions;
create trigger audit_offline_regions_admin
  after insert or update or delete on public.offline_regions
  for each row execute function public.audit_admin_content_change();

drop trigger if exists audit_poi_categories_admin on public.poi_categories;
create trigger audit_poi_categories_admin
  after insert or update or delete on public.poi_categories
  for each row execute function public.audit_admin_content_change();

-- ─────────────────────────────────────────────────────────────
-- Permisos de las funciones nuevas
-- ─────────────────────────────────────────────────────────────

revoke all on function public.admin_moderate_photo(uuid, public.photo_status, text) from public;
revoke all on function public.admin_resolve_report(uuid, public.report_status) from public;
revoke all on function public.admin_ticket_detail(uuid) from public;
revoke all on function public.admin_reply_ticket(uuid, text) from public;
revoke all on function public.admin_assign_ticket(uuid, uuid) from public;
revoke all on function public.admin_set_ticket_status(uuid, public.ticket_status) from public;

grant execute on function public.admin_moderate_photo(uuid, public.photo_status, text) to authenticated;
grant execute on function public.admin_resolve_report(uuid, public.report_status) to authenticated;
grant execute on function public.admin_ticket_detail(uuid) to authenticated;
grant execute on function public.admin_reply_ticket(uuid, text) to authenticated;
grant execute on function public.admin_assign_ticket(uuid, uuid) to authenticated;
grant execute on function public.admin_set_ticket_status(uuid, public.ticket_status) to authenticated;
