-- 0014 · Lugares de OpenStreetMap y filtros activos
-- En simple: cada categoría guarda las etiquetas de OpenStreetMap que la
-- identifican y recordamos qué categorías quiere ver cada persona.

alter table public.poi_categories
  add column if not exists osm_tags jsonb not null default '{}'::jsonb;

comment on column public.poi_categories.osm_tags is
  'Etiquetas de OpenStreetMap que identifican la categoría, por ejemplo {"amenity":["fuel"]}.';

alter table public.user_settings
  add column if not exists active_layers text[] not null
    default array['gas_station', 'hospital']::text[];

comment on column public.user_settings.active_layers is
  'Categorías de lugares activas en el mapa. Los invitados las guardan en su navegador.';

update public.poi_categories as category
set osm_tags = values_table.tags
from (
  values
    ('gas_station', '{"amenity":["fuel"]}'::jsonb),
    ('hospital', '{"amenity":["hospital"]}'::jsonb),
    ('museum', '{"tourism":["museum"]}'::jsonb),
    ('pharmacy', '{"amenity":["pharmacy"]}'::jsonb),
    ('restaurant', '{"amenity":["restaurant"]}'::jsonb),
    ('hotel', '{"tourism":["hotel"]}'::jsonb),
    ('supermarket', '{"shop":["supermarket"]}'::jsonb),
    ('bank', '{"amenity":["bank"]}'::jsonb),
    ('park', '{"leisure":["park"]}'::jsonb),
    ('viewpoint', '{"tourism":["viewpoint"]}'::jsonb),
    ('parking', '{"amenity":["parking"]}'::jsonb),
    ('ev_charging', '{"amenity":["charging_station"]}'::jsonb)
) as values_table(slug, tags)
where category.slug = values_table.slug;
