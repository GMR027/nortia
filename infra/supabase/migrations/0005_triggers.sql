-- 0005 · Triggers de datos
-- En simple: son acciones automáticas que se disparan cuando algo cambia.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;
grant execute on function public.set_updated_at() to anon, authenticated, service_role;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

create trigger legal_documents_set_updated_at
  before update on public.legal_documents
  for each row execute function public.set_updated_at();

create trigger notices_set_updated_at
  before update on public.notices
  for each row execute function public.set_updated_at();

create trigger poi_categories_set_updated_at
  before update on public.poi_categories
  for each row execute function public.set_updated_at();

create trigger saved_places_set_updated_at
  before update on public.saved_places
  for each row execute function public.set_updated_at();

create trigger photos_set_updated_at
  before update on public.photos
  for each row execute function public.set_updated_at();

create trigger photo_reports_set_updated_at
  before update on public.photo_reports
  for each row execute function public.set_updated_at();

create trigger tracks_set_updated_at
  before update on public.tracks
  for each row execute function public.set_updated_at();

create trigger offline_regions_set_updated_at
  before update on public.offline_regions
  for each row execute function public.set_updated_at();

create trigger offline_downloads_set_updated_at
  before update on public.offline_downloads
  for each row execute function public.set_updated_at();

create trigger support_tickets_set_updated_at
  before update on public.support_tickets
  for each row execute function public.set_updated_at();

create trigger data_exports_set_updated_at
  before update on public.data_exports
  for each row execute function public.set_updated_at();

create trigger global_settings_set_updated_at
  before update on public.global_settings
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Alta de una cuenta nueva
-- ─────────────────────────────────────────────────────────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to supabase_auth_admin;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_new_user_preferences()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  detected_locale public.app_locale;
begin
  detected_locale := case
    when lower(coalesce(new.raw_user_meta_data ->> 'locale', '')) like 'en%'
      then 'en'::public.app_locale
    else 'es'::public.app_locale
  end;

  insert into public.user_settings (user_id, locale)
  values (new.id, detected_locale)
  on conflict (user_id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user_preferences() from public;
grant execute on function public.handle_new_user_preferences() to supabase_auth_admin;

drop trigger if exists on_auth_user_created_preferences on auth.users;
create trigger on_auth_user_created_preferences
  after insert on auth.users
  for each row execute function public.handle_new_user_preferences();
