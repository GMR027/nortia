-- 0008 · Semillas
-- En simple: datos iniciales que ya vienen cargados.

insert into public.poi_categories (slug, name_es, name_en, icon, sort_order, is_active)
values
  ('gas_station', 'Gasolinera', 'Gas station', 'fuel', 10, true),
  ('hospital', 'Hospital', 'Hospital', 'hospital', 20, true),
  ('museum', 'Museo', 'Museum', 'landmark', 30, true),
  ('pharmacy', 'Farmacia', 'Pharmacy', 'pill', 40, true),
  ('restaurant', 'Restaurante', 'Restaurant', 'utensils', 50, true),
  ('hotel', 'Hotel', 'Hotel', 'bed', 60, true),
  ('supermarket', 'Supermercado', 'Supermarket', 'shopping-cart', 70, true),
  ('bank', 'Banco', 'Bank', 'banknote', 80, true),
  ('park', 'Parque', 'Park', 'trees', 90, true),
  ('viewpoint', 'Mirador', 'Viewpoint', 'binoculars', 100, true),
  ('parking', 'Estacionamiento', 'Parking', 'square-parking', 110, true),
  ('ev_charging', 'Recarga EV', 'EV charging', 'zap', 120, true)
on conflict (slug) do update
set
  name_es = excluded.name_es,
  name_en = excluded.name_en,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  updated_at = now();

insert into public.global_settings (key, value, description, is_public)
values
  ('min_supported_version', '"0.1.0"'::jsonb, 'Versión mínima que la app acepta', true),
  ('current_version', '"0.1.0"'::jsonb, 'Versión actual publicada', true),
  ('storage_quota_free_mb', '200'::jsonb, 'Cuota de almacenamiento gratis en MB', true),
  ('storage_quota_premium_mb', '2048'::jsonb, 'Cuota de almacenamiento premium en MB', true)
on conflict (key) do nothing;
