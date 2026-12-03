-- 0007 · Seguridad por fila (RLS)
-- En simple: cada persona solo ve sus datos; el contenido público lo ve todo el mundo;
-- el admin puede moderar lo que le corresponde.

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.legal_documents enable row level security;
alter table public.legal_acceptances enable row level security;
alter table public.app_versions enable row level security;
alter table public.notices enable row level security;
alter table public.poi_categories enable row level security;
alter table public.saved_places enable row level security;
alter table public.photos enable row level security;
alter table public.photo_reports enable row level security;
alter table public.tracks enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.offline_regions enable row level security;
alter table public.offline_downloads enable row level security;
alter table public.support_tickets enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.data_exports enable row level security;
alter table public.global_settings enable row level security;

-- ─────────────────────────────────────────────────────────────
-- Perfiles y preferencias
-- ─────────────────────────────────────────────────────────────

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_admin_select" on public.profiles
  for select to authenticated
  using (public.is_admin());

create policy "profiles_admin_update" on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "user_settings_select_own" on public.user_settings
  for select to authenticated
  using (auth.uid() = user_id);

create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "user_settings_admin_select" on public.user_settings
  for select to authenticated
  using (public.is_admin());

create policy "notification_preferences_select_own" on public.notification_preferences
  for select to authenticated
  using (auth.uid() = user_id);

create policy "notification_preferences_insert_own" on public.notification_preferences
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "notification_preferences_update_own" on public.notification_preferences
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "notification_preferences_admin_select" on public.notification_preferences
  for select to authenticated
  using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Legal y avisos
-- ─────────────────────────────────────────────────────────────

create policy "legal_documents_public_read" on public.legal_documents
  for select to anon, authenticated
  using (is_active);

create policy "legal_documents_admin_all" on public.legal_documents
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "legal_acceptances_select_own" on public.legal_acceptances
  for select to authenticated
  using (auth.uid() = user_id);

create policy "legal_acceptances_insert_own" on public.legal_acceptances
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.legal_documents d
      where d.id = document_id
        and d.is_active
    )
  );

create policy "legal_acceptances_admin_select" on public.legal_acceptances
  for select to authenticated
  using (public.is_admin());

create policy "app_versions_public_read" on public.app_versions
  for select to anon, authenticated
  using (true);

create policy "app_versions_admin_all" on public.app_versions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "notices_public_read" on public.notices
  for select to anon, authenticated
  using (is_active and starts_at <= now() and (ends_at is null or ends_at > now()));

create policy "notices_admin_all" on public.notices
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Lugares y fotos
-- ─────────────────────────────────────────────────────────────

create policy "poi_categories_public_read" on public.poi_categories
  for select to anon, authenticated
  using (is_active);

create policy "poi_categories_admin_all" on public.poi_categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "saved_places_select_own" on public.saved_places
  for select to authenticated
  using (auth.uid() = user_id);

create policy "saved_places_insert_own" on public.saved_places
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "saved_places_update_own" on public.saved_places
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "saved_places_delete_own" on public.saved_places
  for delete to authenticated
  using (auth.uid() = user_id);

create policy "saved_places_admin_select" on public.saved_places
  for select to authenticated
  using (public.is_admin());

create policy "photos_select_own_or_public" on public.photos
  for select to authenticated
  using (
    auth.uid() = user_id
    or (status = 'approved' and visibility = 'public')
    or public.is_admin()
  );

create policy "photos_insert_own_place" on public.photos
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.saved_places p
      where p.id = place_id
        and p.user_id = auth.uid()
    )
  );

create policy "photos_update_own" on public.photos
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.saved_places p
      where p.id = place_id
        and p.user_id = auth.uid()
    )
  );

create policy "photos_delete_own" on public.photos
  for delete to authenticated
  using (auth.uid() = user_id);

create policy "photos_admin_all" on public.photos
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "photo_reports_insert_own" on public.photo_reports
  for insert to authenticated
  with check (
    auth.uid() = reporter_id
    and exists (
      select 1
      from public.photos p
      where p.id = photo_id
        and (
          p.user_id = auth.uid()
          or (p.status = 'approved' and p.visibility = 'public')
          or public.is_admin()
        )
    )
  );

create policy "photo_reports_select_own" on public.photo_reports
  for select to authenticated
  using (auth.uid() = reporter_id);

create policy "photo_reports_admin_all" on public.photo_reports
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Actividad
-- ─────────────────────────────────────────────────────────────

create policy "tracks_select_own" on public.tracks
  for select to authenticated
  using (auth.uid() = user_id);

create policy "tracks_insert_own" on public.tracks
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "tracks_update_own" on public.tracks
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "tracks_delete_own" on public.tracks
  for delete to authenticated
  using (auth.uid() = user_id);

create policy "notifications_select_own" on public.notifications
  for select to authenticated
  using (auth.uid() = user_id);

create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated
  using (auth.uid() = user_id);

create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated
  using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────
-- Mapas sin conexión
-- ─────────────────────────────────────────────────────────────

create policy "offline_regions_public_read" on public.offline_regions
  for select to anon, authenticated
  using (is_active);

create policy "offline_regions_admin_all" on public.offline_regions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "offline_downloads_select_own" on public.offline_downloads
  for select to authenticated
  using (auth.uid() = user_id);

create policy "offline_downloads_insert_own" on public.offline_downloads
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "offline_downloads_update_own" on public.offline_downloads
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "offline_downloads_delete_own" on public.offline_downloads
  for delete to authenticated
  using (auth.uid() = user_id);

create policy "offline_downloads_admin_select" on public.offline_downloads
  for select to authenticated
  using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Soporte y administración
-- ─────────────────────────────────────────────────────────────

create policy "support_tickets_select_own" on public.support_tickets
  for select to authenticated
  using (auth.uid() = user_id);

create policy "support_tickets_insert_own" on public.support_tickets
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "support_tickets_admin_all" on public.support_tickets
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "admin_audit_log_admin_select" on public.admin_audit_log
  for select to authenticated
  using (public.is_admin());

create policy "data_exports_select_own" on public.data_exports
  for select to authenticated
  using (auth.uid() = user_id);

create policy "data_exports_insert_own" on public.data_exports
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "data_exports_admin_select" on public.data_exports
  for select to authenticated
  using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Ajustes globales
-- ─────────────────────────────────────────────────────────────

create policy "global_settings_public_read" on public.global_settings
  for select to anon, authenticated
  using (is_public);

create policy "global_settings_admin_all" on public.global_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
