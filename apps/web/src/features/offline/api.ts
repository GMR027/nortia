import { supabase } from '../../lib/supabase'
import { DEFAULT_TILEJSON_URL } from './constants'
import type {
  CustomRegionInput,
  OfflineDownloadRow,
  OfflineRegionRow,
  OfflineStatus,
} from './types'

export const OFFLINE_REGION_COLUMNS =
  'id,slug,name_es,name_en,owner_id,min_lng,min_lat,max_lng,max_lat,min_zoom,max_zoom,version,size_bytes,source_url,is_active'

type DownloadPatch = {
  status: OfflineStatus
  progress_percent?: number
  downloaded_bytes?: number
  total_bytes?: number | null
  last_error?: string | null
  started_at?: string | null
  completed_at?: string | null
}

export async function fetchOfflineRegions(): Promise<OfflineRegionRow[]> {
  const { data, error } = await supabase
    .from('offline_regions')
    .select(OFFLINE_REGION_COLUMNS)
    .eq('is_active', true)
    .order('name_es', { ascending: true })

  if (error) throw error
  return (data ?? []) as OfflineRegionRow[]
}

export async function fetchOfflineDownloads(
  userId: string,
): Promise<OfflineDownloadRow[]> {
  const { data, error } = await supabase
    .from('offline_downloads')
    .select(
      'region_id,status,progress_percent,downloaded_bytes,total_bytes,last_error',
    )
    .eq('user_id', userId)

  if (error) throw error
  return (data ?? []) as OfflineDownloadRow[]
}

export async function saveOfflineDownload(
  userId: string,
  regionId: string,
  patch: DownloadPatch,
): Promise<void> {
  const { error } = await supabase.from('offline_downloads').upsert(
    {
      user_id: userId,
      region_id: regionId,
      ...patch,
    },
    { onConflict: 'user_id,region_id' },
  )

  if (error) throw error
}

export async function deleteOfflineDownload(
  userId: string,
  regionId: string,
): Promise<void> {
  const { error } = await supabase
    .from('offline_downloads')
    .delete()
    .eq('user_id', userId)
    .eq('region_id', regionId)

  if (error) throw error
}

function polygonForBounds(input: CustomRegionInput): string {
  const { minLng, minLat, maxLng, maxLat } = input
  return `SRID=4326;POLYGON((${minLng} ${minLat},${maxLng} ${minLat},${maxLng} ${maxLat},${minLng} ${maxLat},${minLng} ${minLat}))`
}

function customSlug(): string {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `custom-${id}`
}

export async function insertCustomRegion(
  userId: string,
  input: CustomRegionInput,
  sizeBytes: number,
): Promise<OfflineRegionRow> {
  const name = input.name.trim()
  const { data, error } = await supabase
    .from('offline_regions')
    .insert({
      slug: customSlug(),
      name_es: name,
      name_en: name,
      owner_id: userId,
      bounds: polygonForBounds(input),
      version: '1',
      size_bytes: Math.max(1, Math.round(sizeBytes)),
      source_url: DEFAULT_TILEJSON_URL,
      min_zoom: input.minZoom,
      max_zoom: input.maxZoom,
      is_active: true,
    })
    .select(OFFLINE_REGION_COLUMNS)
    .single()

  if (error) throw error
  return data as OfflineRegionRow
}

export async function deleteCustomRegion(regionId: string): Promise<void> {
  const { error } = await supabase
    .from('offline_regions')
    .delete()
    .eq('id', regionId)

  if (error) throw error
}
