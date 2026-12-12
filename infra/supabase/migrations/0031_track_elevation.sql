-- 0031 · Elevación de los recorridos
-- En simple: guardamos cuánto se subió y el perfil de altitud para dibujar
-- la pendiente y el gráfico del detalle.

alter table public.tracks
  add column if not exists ascent_m double precision not null default 0,
  add column if not exists elevation_profile jsonb not null default '[]'::jsonb;

alter table public.tracks
  drop constraint if exists tracks_ascent_m_check,
  add constraint tracks_ascent_m_check check (ascent_m >= 0);

alter table public.tracks
  drop constraint if exists tracks_elevation_profile_check,
  add constraint tracks_elevation_profile_check
    check (jsonb_typeof(elevation_profile) = 'array');

comment on column public.tracks.ascent_m is
  'Desnivel positivo acumulado en metros durante el recorrido.';

comment on column public.tracks.elevation_profile is
  'Array de puntos {lng,lat,ele,d} con altitud y distancia acumulada.';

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
