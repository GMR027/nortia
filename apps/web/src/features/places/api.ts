import { supabase } from '../../lib/supabase'
import { isNetworkError, PlaceError } from './errors'
import type {
  PlaceInput,
  PlacePhoto,
  ReportReason,
  SavedPlace,
} from './types'

const PLACE_SELECT = `
  *,
  category:poi_categories(*),
  photos(*)
`

type RawPlace = Omit<SavedPlace, 'photos' | 'category'> & {
  photos: PlacePhoto[] | null
  category: SavedPlace['category'] | null
}

function normalizePlace(row: RawPlace): SavedPlace {
  return {
    ...row,
    tags: Array.isArray(row.tags) ? row.tags : [],
    photos: (row.photos ?? [])
      .filter((photo) => !photo.deleted_at)
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    category: row.category ?? null,
  }
}

function throwDbError(error: unknown, fallback = 'saveError'): never {
  if (isNetworkError(error)) throw error
  throw new PlaceError(fallback)
}

async function resolveCategoryId(input: PlaceInput): Promise<string | null> {
  if (input.category_id) return input.category_id

  const { data, error } = await supabase
    .from('poi_categories')
    .select('id')
    .eq('slug', input.category_slug)
    .maybeSingle()

  if (error) throwDbError(error, 'saveError')
  return (data as { id: string } | null)?.id ?? null
}

export async function fetchSavedPlaces(): Promise<SavedPlace[]> {
  const { data, error } = await supabase
    .from('saved_places')
    .select(PLACE_SELECT)
    .order('is_favorite', { ascending: false })
    .order('updated_at', { ascending: false })

  if (error) throwDbError(error, 'loadError')

  return ((data ?? []) as unknown as RawPlace[]).map(normalizePlace)
}

export async function fetchSavedPlace(id: string): Promise<SavedPlace | null> {
  const { data, error } = await supabase
    .from('saved_places')
    .select(PLACE_SELECT)
    .eq('id', id)
    .maybeSingle()

  if (error) throwDbError(error, 'loadError')
  return data ? normalizePlace(data as unknown as RawPlace) : null
}

export async function upsertSavedPlace(
  id: string,
  userId: string,
  input: PlaceInput,
): Promise<void> {
  const categoryId = await resolveCategoryId(input)

  const { error } = await supabase.from('saved_places').upsert(
    {
      id,
      user_id: userId,
      name: input.name,
      description: input.description,
      category_id: categoryId,
      tags: input.tags,
      latitude: input.latitude,
      longitude: input.longitude,
      address: input.address,
      is_favorite: input.is_favorite,
    },
    { onConflict: 'id' },
  )

  if (error) throwDbError(error, 'saveError')
}

export async function updateSavedPlace(
  id: string,
  input: PlaceInput,
): Promise<void> {
  const categoryId = await resolveCategoryId(input)

  const { error } = await supabase
    .from('saved_places')
    .update({
      name: input.name,
      description: input.description,
      category_id: categoryId,
      tags: input.tags,
      latitude: input.latitude,
      longitude: input.longitude,
      address: input.address,
      is_favorite: input.is_favorite,
    })
    .eq('id', id)

  if (error) throwDbError(error, 'saveError')
}

export async function setPlaceFavorite(
  id: string,
  favorite: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('saved_places')
    .update({ is_favorite: favorite })
    .eq('id', id)

  if (error) throwDbError(error, 'saveError')
}

export async function fetchPlacePhotoPaths(id: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('photos')
    .select('object_path')
    .eq('place_id', id)

  if (error) throwDbError(error, 'deleteError')
  return ((data ?? []) as Array<{ object_path: string }>).map(
    (photo) => photo.object_path,
  )
}

export async function deleteSavedPlace(id: string): Promise<void> {
  const { error } = await supabase.from('saved_places').delete().eq('id', id)
  if (error) throwDbError(error, 'deleteError')
}

export async function softDeletePhoto(id: string): Promise<void> {
  const { error } = await supabase
    .from('photos')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)

  if (error) throwDbError(error, 'removePhotoError')
}

export async function reportPhoto(
  photoId: string,
  reporterId: string,
  reason: ReportReason,
  details: string,
): Promise<void> {
  const { error } = await supabase.from('photo_reports').insert({
    photo_id: photoId,
    reporter_id: reporterId,
    reason,
    details: details.trim() || null,
    source: 'user',
  })

  if (error) {
    if (error.code === '23505') throw new PlaceError('reportDuplicate')
    if (isNetworkError(error)) throw error
    throw new PlaceError('reportError')
  }
}
