-- 0030 · Límites del marcador personalizado
-- En simple: el marcador se puede ajustar entre 0.5× y 2.0× y el bucket
-- acepta imágenes de hasta 2 MB antes de comprimirlas en el navegador.

alter table public.user_settings
  drop constraint if exists user_settings_marker_scale_check;

alter table public.user_settings
  add constraint user_settings_marker_scale_check
  check (marker_scale between 0.5 and 2.0);

comment on column public.user_settings.marker_scale is
  'Tamaño visual del marcador, entre 0.5 y 2.0.';

update storage.buckets
set
  file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/webp'],
  updated_at = now()
where id = 'markers';
