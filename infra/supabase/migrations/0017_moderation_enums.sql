-- 0017 · Estados y motivos de moderación
-- En simple: añadimos el estado "reportada" y los motivos desnudos/violencia.

alter type public.photo_status
  add value if not exists 'flagged';

alter type public.report_reason
  add value if not exists 'nudity';

alter type public.report_reason
  add value if not exists 'violence';

alter type public.notification_type
  add value if not exists 'photo';

alter table public.photo_reports
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by uuid references auth.users (id) on delete set null;

comment on column public.photo_reports.resolved_at is
  'Cuándo revisó la administración este reporte. Null significa que sigue pendiente.';

comment on column public.photo_reports.resolved_by is
  'Administrador que resolvió el reporte.';

create index if not exists photo_reports_open_idx
  on public.photo_reports (photo_id)
  where resolved_at is null;
