-- 0023 · Mapas sin conexión
-- En simple: aquí viven las regiones que se pueden descargar y el estado de
-- cada descarga. Las regiones públicas las ve todo el mundo; las zonas
-- dibujadas por una persona solo las ve su dueño.

alter table public.offline_regions
  add column if not exists owner_id uuid references auth.users (id) on delete cascade,
  add column if not exists min_zoom smallint not null default 6,
  add column if not exists max_zoom smallint not null default 14,
  add column if not exists min_lng double precision,
  add column if not exists min_lat double precision,
  add column if not exists max_lng double precision,
  add column if not exists max_lat double precision;

comment on column public.offline_regions.owner_id is
  'Dueño de una zona personalizada; nulo en las regiones públicas.';
comment on column public.offline_regions.min_zoom is
  'Zoom mínimo que se descarga de la región.';
comment on column public.offline_regions.max_zoom is
  'Zoom máximo que se descarga de la región.';
comment on column public.offline_regions.min_lng is
  'Esquina oeste de la región, calculada desde bounds.';
comment on column public.offline_regions.min_lat is
  'Esquina sur de la región, calculada desde bounds.';
comment on column public.offline_regions.max_lng is
  'Esquina este de la región, calculada desde bounds.';
comment on column public.offline_regions.max_lat is
  'Esquina norte de la región, calculada desde bounds.';

-- El cliente necesita un rectángulo sencillo, no WKB. Lo calculamos siempre
-- desde el polígono para que bounds siga siendo la única fuente de verdad.
create or replace function public.set_offline_region_bbox()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  new.min_lng := extensions.ST_XMin(new.bounds::extensions.geometry);
  new.min_lat := extensions.ST_YMin(new.bounds::extensions.geometry);
  new.max_lng := extensions.ST_XMax(new.bounds::extensions.geometry);
  new.max_lat := extensions.ST_YMax(new.bounds::extensions.geometry);
  return new;
end;
$$;

revoke all on function public.set_offline_region_bbox() from public;
grant execute on function public.set_offline_region_bbox() to anon, authenticated, service_role;

drop trigger if exists offline_regions_set_bbox on public.offline_regions;
create trigger offline_regions_set_bbox
  before insert or update of bounds on public.offline_regions
  for each row execute function public.set_offline_region_bbox();

-- Rellena las filas que ya existieran (normalmente no hay ninguna).
update public.offline_regions
set bounds = bounds
where min_lng is null or min_lat is null or max_lng is null or max_lat is null;

alter table public.offline_regions
  alter column min_lng set not null,
  alter column min_lat set not null,
  alter column max_lng set not null,
  alter column max_lat set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'offline_regions_zoom_check'
      and conrelid = 'public.offline_regions'::regclass
  ) then
    alter table public.offline_regions
      add constraint offline_regions_zoom_check
      check (
        min_zoom between 0 and 16
        and max_zoom between 0 and 16
        and min_zoom <= max_zoom
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'offline_regions_bbox_check'
      and conrelid = 'public.offline_regions'::regclass
  ) then
    alter table public.offline_regions
      add constraint offline_regions_bbox_check
      check (
        min_lng between -180 and 180
        and max_lng between -180 and 180
        and min_lat between -90 and 90
        and max_lat between -90 and 90
        and min_lng < max_lng
        and min_lat < max_lat
      );
  end if;
end
$$;

create index if not exists offline_regions_owner_idx
  on public.offline_regions (owner_id);

-- Las regiones públicas se leen sin sesión; las personalizadas solo las ve
-- su dueño. Cualquier persona autenticada puede crear una zona propia.
drop policy if exists "offline_regions_public_read" on public.offline_regions;

drop policy if exists "offline_regions_read" on public.offline_regions;
create policy "offline_regions_read" on public.offline_regions
  for select to anon, authenticated
  using (is_active and (owner_id is null or owner_id = auth.uid()));

drop policy if exists "offline_regions_insert_own" on public.offline_regions;
create policy "offline_regions_insert_own" on public.offline_regions
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "offline_regions_update_own" on public.offline_regions;
create policy "offline_regions_update_own" on public.offline_regions
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "offline_regions_delete_own" on public.offline_regions;
create policy "offline_regions_delete_own" on public.offline_regions
  for delete to authenticated
  using (owner_id = auth.uid());

-- La administración gestiona el catálogo público, no las zonas privadas.
drop policy if exists "offline_regions_admin_all" on public.offline_regions;
create policy "offline_regions_admin_all" on public.offline_regions
  for all to authenticated
  using (public.is_admin() and owner_id is null)
  with check (public.is_admin() and owner_id is null);

-- La cuota gratuita de esta fase es de 500 MB. Los topes por perfil
-- (200 MB en low y 1 GB en high) se aplican en el cliente.
update public.global_settings
set value = '500'::jsonb
where key = 'storage_quota_free_mb';

insert into public.offline_regions (
  slug,
  name_es,
  name_en,
  country_code,
  bounds,
  version,
  size_bytes,
  source_url,
  min_zoom,
  max_zoom,
  is_active
)
values
  (
    'centro-la-paz',
    'Centro de La Paz',
    'Downtown La Paz',
    'MX',
    extensions.ST_GeogFromText(
      'POLYGON((-110.34 24.12, -110.29 24.12, -110.29 24.17, -110.34 24.17, -110.34 24.12))'
    ),
    '2026.11',
    3500000,
    'https://tiles.openfreemap.org/planet',
    6,
    14,
    true
  ),
  (
    'la-paz',
    'La Paz',
    'La Paz',
    'MX',
    extensions.ST_GeogFromText(
      'POLYGON((-110.45 24.05, -110.20 24.05, -110.20 24.25, -110.45 24.25, -110.45 24.05))'
    ),
    '2026.11',
    8000000,
    'https://tiles.openfreemap.org/planet',
    6,
    14,
    true
  ),
  (
    'los-cabos',
    'Los Cabos',
    'Los Cabos',
    'MX',
    extensions.ST_GeogFromText(
      'POLYGON((-110.10 22.75, -109.50 22.75, -109.50 23.30, -110.10 23.30, -110.10 22.75))'
    ),
    '2026.11',
    50000000,
    'https://tiles.openfreemap.org/planet',
    6,
    14,
    true
  ),
  (
    'baja-sur',
    'Baja California Sur',
    'Baja California Sur',
    'MX',
    extensions.ST_GeogFromText(
      'POLYGON((-115.10 22.75, -109.35 22.75, -109.35 28.10, -115.10 28.10, -115.10 22.75))'
    ),
    '2026.11',
    350000000,
    'https://tiles.openfreemap.org/planet',
    6,
    12,
    true
  )
on conflict (slug) do update
set
  name_es = excluded.name_es,
  name_en = excluded.name_en,
  country_code = excluded.country_code,
  bounds = excluded.bounds,
  version = excluded.version,
  size_bytes = excluded.size_bytes,
  source_url = excluded.source_url,
  min_zoom = excluded.min_zoom,
  max_zoom = excluded.max_zoom,
  is_active = excluded.is_active;
