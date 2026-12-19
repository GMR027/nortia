-- 0002 · Tipos cerrados
-- En simple: aquí definimos las opciones válidas para roles, estados y modos.

create type public.user_role as enum ('user', 'admin');

create type public.app_locale as enum ('es', 'en');

create type public.measurement_system as enum ('metric', 'imperial');

create type public.performance_mode as enum ('auto', 'fast', 'detailed');

create type public.text_size as enum ('normal', 'large');

create type public.legal_document_type as enum ('terms', 'privacy', 'cookies');

create type public.notice_severity as enum ('info', 'warning', 'critical');

create type public.photo_status as enum ('pending', 'approved', 'rejected', 'hidden');

create type public.photo_visibility as enum ('private', 'public');

create type public.report_reason as enum ('inappropriate', 'spam', 'copyright', 'other');

create type public.report_status as enum ('open', 'reviewing', 'resolved', 'dismissed');

create type public.travel_mode as enum ('walk', 'bike', 'car', 'truck', 'motorcycle', 'ebike');

create type public.notification_type as enum ('system', 'place', 'route', 'offline', 'support', 'admin');

create type public.offline_status as enum ('queued', 'downloading', 'ready', 'failed', 'expired');

create type public.ticket_category as enum ('account', 'map', 'route', 'offline', 'billing', 'other');

create type public.ticket_priority as enum ('low', 'normal', 'high');

create type public.ticket_status as enum ('open', 'in_progress', 'waiting_user', 'resolved', 'closed');

create type public.export_status as enum ('requested', 'processing', 'ready', 'expired', 'failed');

create type public.export_format as enum ('json', 'csv', 'zip');
