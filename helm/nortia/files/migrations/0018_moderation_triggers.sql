-- 0018 · Moderación automática por reportes
-- En simple: tres reportes pendientes marcan la foto como reportada, y un
-- rechazo deja un aviso para la persona dueña de la foto.

create or replace function public.flag_reported_photo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  report_count integer;
begin
  select count(*)
  into report_count
  from public.photo_reports
  where photo_id = new.photo_id
    and resolved_at is null;

  if report_count >= 3 then
    update public.photos
    set status = 'flagged',
        updated_at = now()
    where id = new.photo_id
      and status in ('pending', 'approved');
  end if;

  return new;
end;
$$;

comment on function public.flag_reported_photo() is
  'Marca una foto como flagged cuando acumula tres reportes sin resolver.';

revoke all on function public.flag_reported_photo() from public;

drop trigger if exists photo_reports_flag_photo on public.photo_reports;
create trigger photo_reports_flag_photo
  after insert on public.photo_reports
  for each row
  execute function public.flag_reported_photo();

create or replace function public.notify_photo_rejected()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  notifications_enabled boolean;
  place_name text;
begin
  select coalesce(settings.notifications_enabled, true)
  into notifications_enabled
  from public.user_settings settings
  where settings.user_id = new.user_id;

  if notifications_enabled is false then
    return new;
  end if;

  select name
  into place_name
  from public.saved_places
  where id = new.place_id;

  insert into public.notifications (
    user_id,
    type,
    title_es,
    title_en,
    body_es,
    body_en,
    data,
    link_url
  )
  values (
    new.user_id,
    'photo',
    'Tu foto fue rechazada',
    'Your photo was rejected',
    'La foto de "' || coalesce(place_name, 'tu lugar') ||
      '" no cumple las normas. Puedes revisarla en Mis lugares.',
    'The photo for "' || coalesce(place_name, 'your place') ||
      '" does not follow the rules. You can review it in My places.',
    jsonb_build_object(
      'photo_id', new.id,
      'place_id', new.place_id,
      'status', new.status
    ),
    '/places/' || new.place_id
  );

  return new;
end;
$$;

comment on function public.notify_photo_rejected() is
  'Crea un aviso en la bandeja cuando una foto pasa a rechazada.';

revoke all on function public.notify_photo_rejected() from public;

drop trigger if exists photos_notify_rejected on public.photos;
create trigger photos_notify_rejected
  after update of status on public.photos
  for each row
  when (old.status is distinct from new.status and new.status = 'rejected')
  execute function public.notify_photo_rejected();
