-- 0039 · Presets de bicicletas, motos y scooters para el marcador
-- En simple: suma los modelos recortados de la hoja de ilustraciones.

alter type public.marker_preset add value if not exists 'bike_basket';
alter type public.marker_preset add value if not exists 'bike_green';
alter type public.marker_preset add value if not exists 'bike_black';
alter type public.marker_preset add value if not exists 'moto_white';
alter type public.marker_preset add value if not exists 'scooter_yellow';
alter type public.marker_preset add value if not exists 'scooter_blue';
