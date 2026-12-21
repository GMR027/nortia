-- 0047 · Marcadores personales de lugares
-- En simple: una persona puede crear sus propios marcadores (Casa, Trabajo,
-- Mirador…) con un icono o una imagen, y usarlos en sus lugares guardados.
-- Las categorías que ya existían siguen siendo globales y públicas.

alter table public.poi_categories
  add column if not exists user_id uuid references auth.users (id) on delete cascade,
  add column if not exists image_path text;

comment on column public.poi_categories.user_id is
  'Dueño del marcador personal; nulo en las categorías globales del mapa.';

comment on column public.poi_categories.image_path is
  'Ruta privada de la imagen del marcador en el bucket markers; puede ser nula.';

create index if not exists poi_categories_user_idx
  on public.poi_categories (user_id, sort_order);

alter table public.poi_categories
  drop constraint if exists poi_categories_personal_slug_check,
  add constraint poi_categories_personal_slug_check
    check (user_id is null or slug like 'personal-%');

alter table public.poi_categories
  drop constraint if exists poi_categories_name_check,
  add constraint poi_categories_name_check
    check (
      char_length(btrim(name_es)) between 1 and 80
      and char_length(btrim(name_en)) between 1 and 80
      and char_length(btrim(icon)) between 1 and 40
    );

alter table public.poi_categories
  drop constraint if exists poi_categories_personal_osm_check,
  add constraint poi_categories_personal_osm_check
    check (user_id is null or osm_tags = '{}'::jsonb);

alter table public.poi_categories
  drop constraint if exists poi_categories_image_path_check,
  add constraint poi_categories_image_path_check
    check (
      image_path is null
      or (
        char_length(image_path) between 1 and 512
        and image_path !~ '(^|/)\.\.(/|$)'
      )
    );

alter table public.poi_categories
  drop constraint if exists poi_categories_personal_image_path_check,
  add constraint poi_categories_personal_image_path_check
    check (
      user_id is null
      or image_path is null
      or image_path like user_id::text || '/%'
    );

-- ─────────────────────────────────────────────────────────────
-- Seguridad: cada persona solo ve y edita sus marcadores
-- ─────────────────────────────────────────────────────────────

drop policy if exists "poi_categories_public_read" on public.poi_categories;
create policy "poi_categories_public_read" on public.poi_categories
  for select to anon, authenticated
  using (
    (user_id is null and is_active)
    or user_id = auth.uid()
  );

drop policy if exists "poi_categories_admin_all" on public.poi_categories;
create policy "poi_categories_admin_all" on public.poi_categories
  for all to authenticated
  using (public.is_admin() and user_id is null)
  with check (public.is_admin() and user_id is null);

drop policy if exists "poi_categories_insert_own" on public.poi_categories;
create policy "poi_categories_insert_own" on public.poi_categories
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "poi_categories_update_own" on public.poi_categories;
create policy "poi_categories_update_own" on public.poi_categories
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "poi_categories_delete_own" on public.poi_categories;
create policy "poi_categories_delete_own" on public.poi_categories
  for delete to authenticated
  using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- Exportación de datos: incluir los marcadores personales
-- ─────────────────────────────────────────────────────────────

create or replace function public.export_user_data(target_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'exported_at', to_jsonb(now()),
    'profile', (
      select jsonb_build_object(
        'id', p.id,
        'display_name', p.display_name,
        'username', p.username,
        'avatar_url', p.avatar_url,
        'role', p.role,
        'onboarded_at', p.onboarded_at,
        'created_at', p.created_at,
        'updated_at', p.updated_at
      )
      from public.profiles p
      where p.id = target_user
    ),
    'settings', (
      select to_jsonb(s)
      from public.user_settings s
      where s.user_id = target_user
    ),
    'saved_places', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'description', p.description,
          'category_id', p.category_id,
          'latitude', p.latitude,
          'longitude', p.longitude,
          'address', p.address,
          'is_favorite', p.is_favorite,
          'tags', p.tags,
          'created_at', p.created_at,
          'updated_at', p.updated_at
        )
        order by p.created_at
      )
      from public.saved_places p
      where p.user_id = target_user
    ), '[]'::jsonb),
    'place_markers', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'slug', c.slug,
          'name', c.name_es,
          'icon', c.icon,
          'image_path', c.image_path,
          'created_at', c.created_at,
          'updated_at', c.updated_at
        )
        order by c.created_at
      )
      from public.poi_categories c
      where c.user_id = target_user
    ), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'place_id', p.place_id,
          'bucket_name', p.bucket_name,
          'object_path', p.object_path,
          'mime_type', p.mime_type,
          'size_bytes', p.size_bytes,
          'caption', p.caption,
          'taken_at', p.taken_at,
          'status', p.status,
          'visibility', p.visibility,
          'deleted_at', p.deleted_at,
          'created_at', p.created_at
        )
        order by p.created_at
      )
      from public.photos p
      where p.user_id = target_user
    ), '[]'::jsonb),
    'tracks', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'name', t.name,
          'mode', t.mode,
          'started_at', t.started_at,
          'ended_at', t.ended_at,
          'distance_m', t.distance_m,
          'duration_s', t.duration_s,
          'ascent_m', t.ascent_m,
          'elevation_profile', t.elevation_profile,
          'path', case
            when t.path is null then null
            else extensions.st_asgeojson(t.path)::jsonb
          end,
          'created_at', t.created_at
        )
        order by t.started_at
      )
      from public.tracks t
      where t.user_id = target_user
    ), '[]'::jsonb),
    'legal_acceptances', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'accepted_at', a.accepted_at,
          'type', d.type,
          'version', d.version,
          'title_es', d.title_es,
          'title_en', d.title_en
        )
        order by a.accepted_at
      )
      from public.legal_acceptances a
      join public.legal_documents d on d.id = a.document_id
      where a.user_id = target_user
    ), '[]'::jsonb)
  );
$$;

comment on function public.export_user_data(uuid) is
  'Reúne los datos personales de una cuenta para la función de exportación.';

revoke all on function public.export_user_data(uuid) from public;
grant execute on function public.export_user_data(uuid) to service_role;
