-- 0015 · Lugares guardados con etiquetas y fotos
-- En simple: los lugares pueden llevar etiquetas, las fotos se pueden quitar
-- sin borrarlas del todo y los reportes saben quién los creó.

alter table public.saved_places
  add column if not exists tags text[] not null default '{}'::text[];

alter table public.saved_places
  drop constraint if exists saved_places_tags_limit,
  add constraint saved_places_tags_limit check (cardinality(tags) <= 10);

comment on column public.saved_places.tags is
  'Etiquetas libres del lugar: mirador, café, ruta, etc.';

alter table public.photos
  add column if not exists deleted_at timestamptz;

comment on column public.photos.deleted_at is
  'Si tiene fecha, la foto se ocultó del lugar sin borrar el archivo.';

create index if not exists photos_active_place_idx
  on public.photos (place_id)
  where deleted_at is null;

alter table public.photo_reports
  add column if not exists source text not null default 'user';

alter table public.photo_reports
  drop constraint if exists photo_reports_source_check,
  add constraint photo_reports_source_check
    check (source in ('user', 'admin', 'system'));

comment on column public.photo_reports.source is
  'Origen del reporte: persona, administración o sistema.';

-- Las fotos ocultas no deben aparecer como públicas.
drop policy if exists "photos_select_own_or_public" on public.photos;
create policy "photos_select_own_or_public" on public.photos
  for select to authenticated
  using (
    auth.uid() = user_id
    or (
      status = 'approved'
      and visibility = 'public'
      and deleted_at is null
    )
    or public.is_admin()
  );

drop policy if exists "nortia_place_photos_select" on storage.objects;
create policy "nortia_place_photos_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'place-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1
        from public.photos p
        where p.bucket_name = 'place-photos'
          and p.object_path = storage.objects.name
          and p.status = 'approved'
          and p.visibility = 'public'
          and p.deleted_at is null
      )
    )
  );
