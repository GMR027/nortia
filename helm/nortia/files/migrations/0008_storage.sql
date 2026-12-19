-- 0008 · Storage
-- En simple: creamos las carpetas de archivos y sus candados.
-- Este archivo se aplica con supabase_admin porque storage.buckets y
-- storage.objects pertenecen a supabase_storage_admin.

-- ─────────────────────────────────────────────────────────────
-- Buckets
-- ─────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'avatars',
    'avatars',
    true,
    512000,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'place-photos',
    'place-photos',
    false,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'track-exports',
    'track-exports',
    false,
    10485760,
    array['application/gpx+xml', 'application/geo+json', 'application/json', 'application/zip']
  ),
  (
    'user-exports',
    'user-exports',
    false,
    104857600,
    array['application/json', 'text/csv', 'application/zip']
  ),
  (
    'markers',
    'markers',
    false,
    524288,
    array['image/png', 'image/webp']
  )
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types,
  updated_at = now();

-- ─────────────────────────────────────────────────────────────
-- Políticas de Storage
-- Las rutas empiezan con el ID de la persona: <user_id>/...
-- ─────────────────────────────────────────────────────────────

alter table storage.objects enable row level security;

-- Avatares: lectura pública, escritura solo del dueño.
drop policy if exists "nortia_avatars_public_read" on storage.objects;
create policy "nortia_avatars_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "nortia_avatars_owner_insert" on storage.objects;
create policy "nortia_avatars_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_avatars_owner_update" on storage.objects;
create policy "nortia_avatars_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_avatars_owner_delete" on storage.objects;
create policy "nortia_avatars_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Fotos de lugares: dueño, admin y fotos aprobadas públicas.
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
      )
    )
  );

drop policy if exists "nortia_place_photos_owner_insert" on storage.objects;
create policy "nortia_place_photos_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'place-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_place_photos_owner_update" on storage.objects;
create policy "nortia_place_photos_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'place-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'place-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_place_photos_owner_delete" on storage.objects;
create policy "nortia_place_photos_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'place-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Exportaciones de tracks: solo el dueño.
drop policy if exists "nortia_track_exports_owner_select" on storage.objects;
create policy "nortia_track_exports_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'track-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_track_exports_owner_insert" on storage.objects;
create policy "nortia_track_exports_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'track-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_track_exports_owner_update" on storage.objects;
create policy "nortia_track_exports_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'track-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'track-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_track_exports_owner_delete" on storage.objects;
create policy "nortia_track_exports_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'track-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Exportaciones de datos: solo el dueño; lectura durante 24 horas.
drop policy if exists "nortia_user_exports_owner_select" on storage.objects;
create policy "nortia_user_exports_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'user-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
    and created_at > now() - interval '24 hours'
  );

drop policy if exists "nortia_user_exports_owner_insert" on storage.objects;
create policy "nortia_user_exports_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'user-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_user_exports_owner_update" on storage.objects;
create policy "nortia_user_exports_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'user-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'user-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_user_exports_owner_delete" on storage.objects;
create policy "nortia_user_exports_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'user-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Marcadores personalizados: solo el dueño; PNG/WebP.
drop policy if exists "nortia_markers_owner_select" on storage.objects;
create policy "nortia_markers_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'markers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_markers_owner_insert" on storage.objects;
create policy "nortia_markers_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'markers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_markers_owner_update" on storage.objects;
create policy "nortia_markers_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'markers'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'markers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "nortia_markers_owner_delete" on storage.objects;
create policy "nortia_markers_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'markers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
