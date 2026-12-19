-- 0038 · Presets de auto adicionales para el marcador
-- En simple: suma los autos recortados a la lista de iconos disponibles.

alter type public.marker_preset add value if not exists 'car_blue_coupe';
alter type public.marker_preset add value if not exists 'car_red_coupe';
alter type public.marker_preset add value if not exists 'suv_blue';
