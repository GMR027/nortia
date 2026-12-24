-- Revisión del esquema de Nortia.
-- En simple: comprueba que las tablas, la seguridad y los datos iniciales estén bien.

do $$
declare
  expected_tables text[] := array[
    'profiles',
    'user_settings',
    'notification_preferences',
    'legal_documents',
    'legal_acceptances',
    'app_versions',
    'notices',
    'announcement_reads',
    'user_version_seen',
    'poi_categories',
    'saved_places',
    'photos',
    'photo_reports',
    'tracks',
    'notifications',
    'push_subscriptions',
    'offline_regions',
    'offline_downloads',
    'support_tickets',
    'admin_audit_log',
    'data_exports',
    'global_settings'
  ];
  missing_tables text;
  rls_off text;
  missing_profiles bigint;
  missing_buckets text;
  wrong_buckets text;
  storage_policy_count bigint;
begin
  select string_agg(t, ', ')
  into missing_tables
  from unnest(expected_tables) as t
  where not exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = t
  );

  if missing_tables is not null then
    raise exception 'Faltan tablas: %', missing_tables;
  end if;

  select string_agg(tablename, ', ')
  into rls_off
  from pg_tables
  where schemaname = 'public'
    and tablename = any(expected_tables)
    and not rowsecurity;

  if rls_off is not null then
    raise exception 'RLS está apagado en: %', rls_off;
  end if;

  if (select count(*) from public.poi_categories) < 12 then
    raise exception 'Faltan categorías de POI.';
  end if;

  if (select count(*) from public.global_settings) < 4 then
    raise exception 'Faltan ajustes globales.';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'is_admin'
  ) then
    raise exception 'Falta la función is_admin().';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'log_admin_action'
  ) then
    raise exception 'Falta la función log_admin_action().';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and tgname = 'on_auth_user_created'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de perfil para cuentas nuevas.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and tgname = 'on_auth_user_created_preferences'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de preferencias para cuentas nuevas.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'onboarded_at'
  ) then
    raise exception 'Falta profiles.onboarded_at. Aplica la migración 0010.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'two_factor_method'
  ) then
    raise exception 'Falta user_settings.two_factor_method. Aplica la migración 0011.';
  end if;

  if to_regprocedure('public.list_my_sessions()') is null then
    raise exception 'Falta public.list_my_sessions(). Aplica la migración 0011.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'username'
  ) then
    raise exception 'Falta profiles.username. Aplica la migración 0012.';
  end if;

  if to_regprocedure('public.username_available(text)') is null then
    raise exception 'Falta public.username_available(text). Aplica la migración 0012.';
  end if;

  if to_regprocedure('public.export_user_data(uuid)') is null then
    raise exception 'Falta public.export_user_data(uuid). Aplica la migración 0012.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'map_style'
  ) then
    raise exception 'Falta user_settings.map_style. Aplica la migración 0013.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'map_color_profiles'
  ) then
    raise exception 'Falta user_settings.map_color_profiles. Aplica la migración 0046.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'map_color_profile_id'
  ) then
    raise exception 'Falta user_settings.map_color_profile_id. Aplica la migración 0046.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'poi_categories'
      and column_name = 'osm_tags'
  ) then
    raise exception 'Falta poi_categories.osm_tags. Aplica la migración 0014.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'poi_categories'
      and column_name in ('user_id', 'image_path')
  ) < 2 then
    raise exception 'Faltan los campos de marcadores personales. Aplica la migración 0047.';
  end if;

  if (
    select count(*)
    from pg_policies
    where schemaname = 'public'
      and tablename = 'poi_categories'
      and policyname in (
        'poi_categories_insert_own',
        'poi_categories_update_own',
        'poi_categories_delete_own'
      )
  ) < 3 then
    raise exception 'Faltan las políticas de marcadores personales. Aplica la migración 0047.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'active_layers'
  ) then
    raise exception 'Falta user_settings.active_layers. Aplica la migración 0014.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'vehicle_profile'
  ) then
    raise exception 'Falta user_settings.vehicle_profile. Aplica la migración 0019.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'junction_view_mode'
  ) then
    raise exception 'Falta user_settings.junction_view_mode. Aplica la migración 0020.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name in (
        'junction_view_mode',
        'junction_view_layout',
        'junction_view_trigger',
        'junction_view_distance_m',
        'junction_view_duration'
      )
  ) < 5 then
    raise exception 'Faltan columnas de la vista de maniobra. Aplica la migración 0020.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_junction_view_distance_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    raise exception 'Falta la validación de distancia de la vista de maniobra. Aplica la migración 0020.';
  end if;

  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.marker_preset'::regtype
      and enumlabel = 'custom_png'
  ) then
    raise exception 'Falta el enum marker_preset. Aplica la migración 0021.';
  end if;

  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.marker_anchor'::regtype
      and enumlabel = 'center'
  ) then
    raise exception 'Falta el enum marker_anchor. Aplica la migración 0021.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name in (
        'marker_preset',
        'marker_custom_path',
        'marker_anchor',
        'marker_scale',
        'marker_rotation'
      )
  ) < 5 then
    raise exception 'Faltan columnas del marcador. Aplica la migración 0021.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_marker_scale_check'
      and conrelid = 'public.user_settings'::regclass
      and pg_get_constraintdef(oid) like '%0.5%'
      and pg_get_constraintdef(oid) like '%2.0%'
  ) then
    raise exception 'La escala del marcador debe estar entre 0.5 y 2.0. Aplica la migración 0030.';
  end if;

  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.voice_locale'::regtype
      and enumlabel = 'es_MX'
  ) then
    raise exception 'Falta el enum voice_locale. Aplica la migración 0022.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name in ('voice_locale', 'voice_volume', 'voice_rate')
  ) < 3 then
    raise exception 'Faltan columnas de voz. Aplica la migración 0022.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_voice_rate_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    raise exception 'Falta la validación de velocidad de voz. Aplica la migración 0022.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name in (
        'a11y_text_large',
        'a11y_high_contrast',
        'a11y_reduce_motion',
        'location_consent'
      )
  ) < 4 then
    raise exception 'Faltan las preferencias de accesibilidad y privacidad. Aplica la migración 0029.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'profile_visibility'
  ) then
    raise exception 'Falta profiles.profile_visibility. Aplica la migración 0029.';
  end if;

  if (
    select count(*)
    from pg_enum
    where enumtypid = 'public.profile_visibility'::regtype
      and enumlabel in ('private', 'public')
  ) < 2 then
    raise exception 'Falta el enum profile_visibility. Aplica la migración 0029.';
  end if;

  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.user_role'::regtype
      and enumlabel = 'super_admin'
  ) then
    raise exception 'Falta el rol super_admin. Aplica la migración 0032.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name in ('is_admin', 'is_premium')
  ) < 2 then
    raise exception 'Faltan profiles.is_admin e is_premium. Aplica la migración 0033.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'is_admin'
      and is_generated = 'ALWAYS'
  ) then
    raise exception 'profiles.is_admin debe ser una columna generada. Aplica la migración 0033.';
  end if;

  if (
    select count(*)
    from pg_trigger
    where tgrelid = 'public.profiles'::regclass
      and tgname in ('profiles_protect_role', 'profiles_protect_premium')
      and not tgisinternal
  ) < 2 then
    raise exception 'Falta la protección de rol y Premium. Aplica la migración 0033.';
  end if;

  if to_regprocedure('public.is_super_admin()') is null then
    raise exception 'Falta public.is_super_admin(). Aplica la migración 0033.';
  end if;

  if to_regprocedure('public.admin_overview()') is null
     or to_regprocedure('public.admin_users(text,integer,integer)') is null
     or to_regprocedure('public.admin_user_detail(uuid)') is null
     or to_regprocedure('public.admin_set_premium(uuid,boolean)') is null
     or to_regprocedure('public.admin_set_role(uuid,public.user_role)') is null then
    raise exception 'Faltan las funciones del panel de administración. Aplica la migración 0033.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'support_tickets'
      and column_name in ('admin_notes', 'admin_notes_by', 'admin_notes_at')
  ) < 3 then
    raise exception 'Faltan las respuestas internas de tickets. Aplica la migración 0034.';
  end if;

  if to_regprocedure('public.admin_moderate_photo(uuid,public.photo_status,text)') is null
     or to_regprocedure('public.admin_resolve_report(uuid,public.report_status)') is null
     or to_regprocedure('public.admin_ticket_detail(uuid)') is null
     or to_regprocedure('public.admin_reply_ticket(uuid,text)') is null
     or to_regprocedure('public.admin_assign_ticket(uuid,uuid)') is null
     or to_regprocedure('public.admin_set_ticket_status(uuid,public.ticket_status)') is null then
    raise exception 'Faltan las funciones de moderación y tickets. Aplica la migración 0034.';
  end if;

  if to_regclass('public.support_messages') is null
     or to_regprocedure('public.support_send_message(uuid,text)') is null
     or to_regprocedure('public.support_mark_read(uuid)') is null
     or to_regprocedure('public.support_inbox(boolean)') is null then
    raise exception 'Falta el soporte por mensajes. Aplica la migración 0051.';
  end if;

  if has_table_privilege('authenticated', 'public.support_messages', 'INSERT')
     or has_column_privilege('authenticated', 'public.support_messages', 'sender_id', 'SELECT') then
    raise exception 'Los mensajes de soporte tienen permisos de más. Aplica la migración 0051.';
  end if;

  if has_column_privilege(
    'authenticated',
    'public.support_tickets',
    'admin_notes',
    'SELECT'
  ) then
    raise exception 'Las notas internas de tickets están expuestas. Aplica la migración 0034.';
  end if;

  if (
    select count(*)
    from pg_trigger
    where tgrelid in (
      'public.legal_documents'::regclass,
      'public.notices'::regclass,
      'public.app_versions'::regclass,
      'public.offline_regions'::regclass,
      'public.poi_categories'::regclass
    )
      and tgname like 'audit_%_admin'
      and not tgisinternal
  ) < 5 then
    raise exception 'Falta la auditoría del contenido. Aplica la migración 0034.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.legal_documents'::regclass
      and tgname = 'legal_documents_single_active'
      and not tgisinternal
  ) then
    raise exception 'Falta la versión legal única. Aplica la migración 0034.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name in ('banned_at', 'ban_expires_at', 'ban_reason', 'banned_by')
  ) < 4 then
    raise exception 'Faltan los campos de baneo. Aplica la migración 0035.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.profiles'::regclass
      and tgname = 'profiles_protect_ban'
      and not tgisinternal
  ) then
    raise exception 'Falta la protección de los campos de baneo. Aplica la migración 0035.';
  end if;

  if (
    select count(*)
    from pg_enum
    where enumtypid = 'public.ticket_category'::regtype
      and enumlabel in ('bug', 'feature')
  ) < 2 then
    raise exception 'Faltan las categorías bug y feature. Aplica la migración 0036.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'support_tickets'
      and column_name in (
        'ticket_number',
        'attachment_bucket',
        'attachment_path',
        'attachment_name',
        'attachment_mime_type',
        'attachment_size_bytes'
      )
  ) < 6 then
    raise exception 'Faltan el número y el adjunto de tickets. Aplica la migración 0037.';
  end if;

  if to_regprocedure('public.support_create_ticket(text,text,public.ticket_category,text,text,text,text,bigint)') is null
     or to_regprocedure('public.support_my_tickets()') is null then
    raise exception 'Faltan las funciones de soporte. Aplica la migración 0037.';
  end if;

  if has_table_privilege('authenticated', 'public.support_tickets', 'INSERT') then
    raise exception 'El navegador todavía puede insertar tickets directamente. Aplica la migración 0037.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'offline_regions'
      and column_name in (
        'owner_id',
        'min_zoom',
        'max_zoom',
        'min_lng',
        'min_lat',
        'max_lng',
        'max_lat'
      )
  ) < 7 then
    raise exception 'Faltan columnas de mapas sin conexión. Aplica la migración 0023.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.offline_regions'::regclass
      and tgname = 'offline_regions_set_bbox'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de bbox de las regiones. Aplica la migración 0023.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'offline_regions_bbox_check'
      and conrelid = 'public.offline_regions'::regclass
  ) then
    raise exception 'Falta la validación de bbox de las regiones. Aplica la migración 0023.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'offline_regions_zoom_check'
      and conrelid = 'public.offline_regions'::regclass
  ) then
    raise exception 'Falta la validación de zoom de las regiones. Aplica la migración 0023.';
  end if;

  if (select count(*) from public.offline_regions where is_active) < 4 then
    raise exception 'Faltan regiones de mapas sin conexión. Aplica la migración 0023.';
  end if;

  if exists (
    select 1
    from public.offline_regions
    where is_active
      and (size_bytes <= 0 or source_url is null or max_zoom < min_zoom)
  ) then
    raise exception 'Hay regiones sin tamaño, fuente o zooms válidos.';
  end if;

  if not exists (
    select 1
    from public.global_settings
    where key = 'storage_quota_free_mb'
      and value = '500'::jsonb
  ) then
    raise exception 'La cuota gratuita debe ser de 500 MB. Aplica la migración 0023.';
  end if;

  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.legal_document_type'::regtype
      and enumlabel = 'legal_notice'
  ) then
    raise exception 'Falta el tipo legal_notice. Aplica la migración 0027.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'legal_documents'
      and column_name = 'requires_reacceptance'
  ) then
    raise exception 'Falta legal_documents.requires_reacceptance. Aplica la migración 0028.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'legal_acceptances'
      and column_name = 'ip_hash'
  ) then
    raise exception 'Falta legal_acceptances.ip_hash. Aplica la migración 0028.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'legal_acceptances_ip_hash_check'
      and conrelid = 'public.legal_acceptances'::regclass
  ) then
    raise exception 'Falta la validación del hash de IP legal. Aplica la migración 0028.';
  end if;

  if (select count(*) from public.legal_documents) < 4 then
    raise exception 'Faltan los documentos legales iniciales. Aplica la migración 0028.';
  end if;

  if not exists (
    select 1
    from public.legal_documents
    where type = 'terms'
      and is_active
      and requires_reacceptance
  ) then
    raise exception 'Los términos vigentes deben pedir reaceptación. Aplica la migración 0028.';
  end if;

  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'legal_acceptances'
      and policyname = 'legal_acceptances_insert_own'
  ) then
    raise exception 'El navegador no debe escribir aceptaciones legales. Aplica la migración 0028.';
  end if;

  if (
    select count(*)
    from pg_enum
    where enumtypid = 'public.notification_category'::regtype
  ) < 5 then
    raise exception 'Falta el enum notification_category. Aplica la migración 0024.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'notifications'
      and column_name in ('category', 'expires_at')
  ) < 2 then
    raise exception 'Faltan columnas del centro de notificaciones. Aplica la migración 0024.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'notification_preferences'
      and column_name in (
        'notify_system',
        'notify_traffic',
        'notify_updates',
        'notify_social',
        'notify_promotions',
        'quiet_hours_enabled',
        'quiet_hours_timezone'
      )
  ) < 7 then
    raise exception 'Faltan preferencias de notificaciones. Aplica la migración 0024.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'notification_preferences_quiet_hours_enabled'
      and conrelid = 'public.notification_preferences'::regclass
  ) then
    raise exception 'Falta la validación del horario de silencio. Aplica la migración 0024.';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'notification_push_allowed'
  ) then
    raise exception 'Falta la función notification_push_allowed. Aplica la migración 0024.';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'dispatch_notification_push'
      and pg_get_functiondef(p.oid) like '%notification_push_allowed%'
  ) then
    raise exception 'El trigger de push no comprueba las preferencias. Aplica la migración 0025.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'app_versions'
      and column_name in ('changelog_md', 'changelog_md_en', 'is_stable')
  ) < 3 then
    raise exception 'Faltan columnas del changelog. Aplica la migración 0026.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.app_versions'::regclass
      and tgname = 'app_versions_notify_publish'
      and not tgisinternal
  ) then
    raise exception 'Falta el aviso automático de versiones. Aplica la migración 0044.';
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notices'
      and policyname = 'notices_authenticated_history_read'
  ) then
    raise exception 'Falta el historial de avisos para cuentas. Aplica la migración 0026.';
  end if;

  if not exists (
    select 1 from public.app_versions where version = '0.1.0'
  ) then
    raise exception 'Falta la versión inicial del changelog. Aplica la migración 0026.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'app_versions'
      and column_name in (
        'android_version_code', 'android_apk_path',
        'android_apk_sha256', 'android_apk_size_bytes'
      )
  ) < 4 then
    raise exception 'Faltan columnas Android en app_versions. Aplica la migración 0044.';
  end if;

  if not exists (
    select 1 from public.global_settings
    where key = 'min_supported_android_version_code'
      and jsonb_typeof(value) = 'number'
  ) then
    raise exception 'Falta min_supported_android_version_code. Aplica la migración 0044.';
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    raise exception 'notifications no está en Realtime. Aplica la migración 0024.';
  end if;

  if not exists (
    select 1
    from pg_extension
    where extname = 'pg_net'
  ) then
    raise exception 'Falta la extensión pg_net para enviar push. Aplica la migración 0024.';
  end if;

  if not exists (
    select 1
    from cron.job
    where jobname = 'nortia-purge-notifications'
  ) then
    raise exception 'Falta la limpieza diaria de avisos. Aplica la migración 0024.';
  end if;

  if exists (
    select 1
    from public.poi_categories
    where user_id is null
      and osm_tags = '{}'::jsonb
  ) then
    raise exception 'Hay categorías de POI sin etiquetas de OpenStreetMap.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'saved_places'
      and column_name = 'tags'
  ) then
    raise exception 'Falta saved_places.tags. Aplica la migración 0015.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'photos'
      and column_name = 'deleted_at'
  ) then
    raise exception 'Falta photos.deleted_at. Aplica la migración 0015.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'photo_reports'
      and column_name = 'source'
  ) then
    raise exception 'Falta photo_reports.source. Aplica la migración 0015.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'photo_reports'
      and column_name = 'resolved_at'
  ) then
    raise exception 'Falta photo_reports.resolved_at. Aplica la migración 0017.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.photo_reports'::regclass
      and tgname = 'photo_reports_flag_photo'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de reportes. Aplica la migración 0018.';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.photos'::regclass
      and tgname = 'photos_notify_rejected'
      and not tgisinternal
  ) then
    raise exception 'Falta el trigger de rechazo. Aplica la migración 0018.';
  end if;

  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.photo_status'::regtype
      and enumlabel = 'flagged'
  ) then
    raise exception 'Falta el estado flagged. Aplica la migración 0017.';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tracks'
      and column_name in ('ascent_m', 'elevation_profile')
  ) < 2 then
    raise exception 'Faltan ascent_m y elevation_profile en tracks. Aplica la migración 0031.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracks_elevation_profile_check'
      and conrelid = 'public.tracks'::regclass
  ) then
    raise exception 'Falta la validación del perfil de elevación. Aplica la migración 0031.';
  end if;

  if to_regclass('storage.buckets') is null then
    raise exception 'Falta el esquema storage. Levanta Supabase con pnpm supabase:up.';
  end if;

  select string_agg(b, ', ')
  into missing_buckets
  from unnest(array['avatars', 'place-photos', 'track-exports', 'user-exports', 'markers', '_support', 'app-releases']) as b
  where not exists (
    select 1
    from storage.buckets
    where id = b
  );

  if missing_buckets is not null then
    raise exception 'Faltan buckets: %', missing_buckets;
  end if;

  select string_agg(id, ', ')
  into wrong_buckets
  from storage.buckets
  where id in ('avatars', 'place-photos', 'track-exports', 'user-exports', 'markers', '_support', 'app-releases')
    and (
      (id = 'avatars' and (public is not true or file_size_limit <> 512000))
      or (id = 'place-photos' and (public is not false or file_size_limit <> 2097152))
      or (id = 'track-exports' and (public is not false or file_size_limit <> 10485760))
      or (id = 'user-exports' and (public is not false or file_size_limit <> 104857600))
      or (id = 'markers' and (public is not false or file_size_limit <> 2097152))
      or (id = '_support' and (public is not false or file_size_limit <> 10485760))
      or (id = 'app-releases' and (public is not true or file_size_limit <> 157286400))
    );

  if wrong_buckets is not null then
    raise exception 'Buckets con configuración incorrecta: %', wrong_buckets;
  end if;

  if not (
    select c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'storage'
      and c.relname = 'objects'
  ) then
    raise exception 'RLS está apagado en storage.objects.';
  end if;

  select count(*)
  into storage_policy_count
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname like 'nortia_%';

  if storage_policy_count < 27 then
    raise exception 'Faltan políticas de Storage: hay %, se esperan al menos 27.', storage_policy_count;
  end if;

  select count(*)
  into missing_profiles
  from auth.users u
  left join public.profiles p on p.id = u.id
  where p.id is null;

  if missing_profiles > 0 then
    raise exception 'Hay % cuenta(s) sin perfil. Ejecuta el backfill.', missing_profiles;
  end if;
end;
$$;

select
  'OK' as resultado,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in (
    'profiles', 'user_settings', 'notification_preferences', 'legal_documents',
    'legal_acceptances', 'app_versions', 'notices', 'announcement_reads',
    'user_version_seen', 'poi_categories', 'saved_places', 'photos', 'photo_reports',
    'tracks', 'notifications', 'push_subscriptions', 'offline_regions',
    'offline_downloads', 'support_tickets', 'admin_audit_log', 'data_exports',
    'global_settings'
  )) as tablas,
  (select count(*) from public.poi_categories) as categorias,
  (select count(*) from public.global_settings) as ajustes,
  (select count(*) from pg_tables where schemaname = 'public' and rowsecurity) as tablas_con_rls,
  (select count(*) from storage.buckets where id in ('avatars', 'place-photos', 'track-exports', 'user-exports', 'markers', '_support', 'app-releases')) as buckets,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'nortia_%') as storage_policies;
