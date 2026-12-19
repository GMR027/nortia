-- 0004 · Índices
-- En simple: los índices son como el índice de un libro; hacen que buscar sea rápido.

-- Identidad y preferencias
create index profiles_role_idx on public.profiles (role);
create index user_settings_locale_idx on public.user_settings (locale);
create index notification_preferences_push_idx on public.notification_preferences (push_enabled);

-- Legal y avisos
create index legal_documents_active_idx on public.legal_documents (type, effective_at desc) where is_active;
create index legal_acceptances_user_idx on public.legal_acceptances (user_id);
create index legal_acceptances_document_idx on public.legal_acceptances (document_id);
create index app_versions_released_idx on public.app_versions (released_at desc);
create index notices_active_idx on public.notices (is_active, starts_at, ends_at);

-- Lugares y fotos
create index poi_categories_active_idx on public.poi_categories (is_active, sort_order);
create index saved_places_user_idx on public.saved_places (user_id);
create index saved_places_category_idx on public.saved_places (category_id);
create index saved_places_favorite_idx on public.saved_places (user_id, is_favorite, created_at desc);
create index saved_places_location_gist on public.saved_places using gist (location);
create index photos_place_idx on public.photos (place_id);
create index photos_user_idx on public.photos (user_id);
create index photos_status_idx on public.photos (status);
create index photos_public_idx on public.photos (status, visibility) where status = 'approved' and visibility = 'public';
create index photo_reports_photo_idx on public.photo_reports (photo_id);
create index photo_reports_reporter_idx on public.photo_reports (reporter_id);
create index photo_reports_status_idx on public.photo_reports (status, created_at);

-- Actividad
create index tracks_user_started_idx on public.tracks (user_id, started_at desc);
create index tracks_path_gist on public.tracks using gist (path);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Mapas sin conexión
create index offline_regions_active_idx on public.offline_regions (is_active);
create index offline_regions_bounds_gist on public.offline_regions using gist (bounds);
create index offline_downloads_user_status_idx on public.offline_downloads (user_id, status);
create index offline_downloads_region_idx on public.offline_downloads (region_id);

-- Soporte y administración
create index support_tickets_user_created_idx on public.support_tickets (user_id, created_at desc);
create index support_tickets_status_idx on public.support_tickets (status, priority, created_at);
create index support_tickets_assigned_idx on public.support_tickets (assigned_to);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_admin_idx on public.admin_audit_log (admin_id);
create index admin_audit_log_entity_idx on public.admin_audit_log (entity_type, entity_id);
create index data_exports_user_created_idx on public.data_exports (user_id, created_at desc);
create index data_exports_status_idx on public.data_exports (status);
create index global_settings_public_idx on public.global_settings (is_public);
