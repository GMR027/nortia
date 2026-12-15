-- 0041 · Mapa 3D inmersivo
-- En simple: guarda si la persona activó el mapa 3D para equipos compatibles.

alter table public.user_settings
  add column if not exists map_3d_immersive boolean not null default false;

comment on column public.user_settings.map_3d_immersive is
  'Activa el mapa 3D inmersivo en equipos con WebGL y rendimiento suficiente.';
