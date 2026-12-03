-- 0003 · Tablas
-- En simple: estos son los "cajones" donde vive la información de Nortia.
-- Todos los datos personales apuntan a auth.users y se borran con la cuenta.

-- ─────────────────────────────────────────────────────────────
-- Identidad y preferencias
-- ─────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  role public.user_role not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Datos públicos y rol de cada persona.';

create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  locale public.app_locale not null default 'es',
  measurement_system public.measurement_system not null default 'metric',
  performance_mode public.performance_mode not null default 'auto',
  text_size public.text_size not null default 'normal',
  high_contrast boolean not null default false,
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_settings is 'Preferencias de idioma, medidas, rendimiento y accesibilidad.';

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_enabled boolean not null default true,
  email_enabled boolean not null default false,
  place_updates boolean not null default true,
  route_updates boolean not null default true,
  offline_ready boolean not null default true,
  admin_messages boolean not null default true,
  quiet_hours_start time,
  quiet_hours_end time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_preferences_quiet_hours check (
    (quiet_hours_start is null and quiet_hours_end is null)
    or (quiet_hours_start is not null and quiet_hours_end is not null)
  )
);

comment on table public.notification_preferences is 'Qué avisos quiere recibir cada persona y en qué horario.';

-- ─────────────────────────────────────────────────────────────
-- Legal y avisos
-- ─────────────────────────────────────────────────────────────

create table public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  type public.legal_document_type not null,
  version text not null,
  title_es text not null,
  title_en text not null,
  content_es text not null,
  content_en text not null,
  effective_at timestamptz not null default now(),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (type, version)
);

comment on table public.legal_documents is 'Términos, privacidad y cookies, con su versión y fecha.';

create table public.legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null references public.legal_documents (id) on delete restrict,
  accepted_at timestamptz not null default now(),
  user_agent text,
  unique (user_id, document_id)
);

comment on table public.legal_acceptances is 'Constancia de qué documento aceptó cada persona y cuándo.';

create table public.app_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  notes_es text,
  notes_en text,
  released_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

comment on table public.app_versions is 'Historial de versiones publicadas de la app.';

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  title_es text not null,
  title_en text not null,
  body_es text not null,
  body_en text not null,
  severity public.notice_severity not null default 'info',
  link_url text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notices_dates check (ends_at is null or ends_at > starts_at)
);

comment on table public.notices is 'Avisos globales que se muestran en la app.';

-- ─────────────────────────────────────────────────────────────
-- Lugares y fotos
-- ─────────────────────────────────────────────────────────────

create table public.poi_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_es text not null,
  name_en text not null,
  icon text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.poi_categories is 'Categorías de lugares: gasolinera, hospital, museo, etc.';

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text,
  category_id uuid references public.poi_categories (id) on delete set null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  location extensions.geography(Point, 4326) generated always as (
    extensions.st_setsrid(extensions.st_makepoint(longitude, latitude), 4326)::extensions.geography
  ) stored,
  address text,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.saved_places is 'Lugares que cada persona guarda en su mapa.';

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  place_id uuid not null references public.saved_places (id) on delete cascade,
  bucket_name text not null default 'place-photos',
  object_path text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes > 0),
  caption text,
  taken_at timestamptz,
  status public.photo_status not null default 'pending',
  visibility public.photo_visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_name, object_path)
);

comment on table public.photos is 'Fotos de lugares; pueden ser privadas o públicas tras revisión.';

create table public.photo_reports (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason public.report_reason not null,
  details text,
  status public.report_status not null default 'open',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (photo_id, reporter_id)
);

comment on table public.photo_reports is 'Reportes de fotos inapropiadas para que un admin las revise.';

-- ─────────────────────────────────────────────────────────────
-- Actividad
-- ─────────────────────────────────────────────────────────────

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text,
  mode public.travel_mode not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  distance_m double precision check (distance_m is null or distance_m >= 0),
  duration_s integer check (duration_s is null or duration_s >= 0),
  path extensions.geography(LineString, 4326),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tracks_dates check (ended_at is null or ended_at >= started_at)
);

comment on table public.tracks is 'Recorridos privados de cada persona.';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type public.notification_type not null,
  title_es text not null,
  title_en text not null,
  body_es text not null,
  body_en text not null,
  data jsonb not null default '{}'::jsonb,
  link_url text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.notifications is 'Bandeja de avisos de cada persona.';

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

comment on table public.push_subscriptions is 'Suscripciones de notificaciones push del navegador.';

-- ─────────────────────────────────────────────────────────────
-- Mapas sin conexión
-- ─────────────────────────────────────────────────────────────

create table public.offline_regions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_es text not null,
  name_en text not null,
  country_code text not null default 'MX',
  bounds extensions.geography(Polygon, 4326) not null,
  version text not null default '1',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  source_url text,
  checksum text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.offline_regions is 'Regiones que se pueden descargar para usar sin internet.';

create table public.offline_downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  region_id uuid not null references public.offline_regions (id) on delete cascade,
  status public.offline_status not null default 'queued',
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  downloaded_bytes bigint not null default 0 check (downloaded_bytes >= 0),
  total_bytes bigint check (total_bytes is null or total_bytes >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, region_id)
);

comment on table public.offline_downloads is 'Estado de la descarga de cada región para cada persona.';

-- ─────────────────────────────────────────────────────────────
-- Soporte y administración
-- ─────────────────────────────────────────────────────────────

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null,
  description text not null,
  category public.ticket_category not null default 'other',
  priority public.ticket_priority not null default 'normal',
  status public.ticket_status not null default 'open',
  assigned_to uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

comment on table public.support_tickets is 'Tickets de ayuda que abre el equipo o las personas.';

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users (id) on delete set null,
  admin_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);

comment on table public.admin_audit_log is 'Bitácora inmutable de acciones de administración.';

create table public.data_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.export_status not null default 'requested',
  format public.export_format not null default 'json',
  bucket_name text not null default 'data-exports',
  object_path text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.data_exports is 'Solicitudes de exportación de datos personales.';

create table public.global_settings (
  key text primary key,
  value jsonb not null,
  description text,
  is_public boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.global_settings is 'Ajustes globales de la app, como versiones y cuotas.';
