-- 0042 · Estilo automático de día/noche
-- En simple: añade la opción Automático al estilo del mapa.

alter type public.map_style add value if not exists 'auto';
