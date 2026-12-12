export type OfflineStatus =
  | 'queued'
  | 'downloading'
  | 'ready'
  | 'failed'
  | 'expired'

export type OfflineRegionRow = {
  id: string
  slug: string
  name_es: string
  name_en: string
  owner_id: string | null
  min_lng: number
  min_lat: number
  max_lng: number
  max_lat: number
  min_zoom: number
  max_zoom: number
  version: string
  size_bytes: number
  source_url: string | null
  is_active: boolean
}

export type OfflineDownloadRow = {
  region_id: string
  status: OfflineStatus
  progress_percent: number
  downloaded_bytes: number
  total_bytes: number | null
  last_error: string | null
}

export type OfflineLocalStatus = 'downloading' | 'ready' | 'failed'

export type OfflineLocalEntry = {
  userId: string
  regionId: string
  slug: string
  nameEs: string
  nameEn: string
  ownerId: string | null
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
  minZoom: number
  maxZoom: number
  version: string
  sizeBytes: number
  cacheName: string
  status: OfflineLocalStatus
  progress: number
  downloadedBytes: number
  totalBytes: number | null
  lastError: string | null
  updatedAt: string
}

export type OfflineRegionState = OfflineRegionRow & {
  downloaded: boolean
  updateAvailable: boolean
  localStatus: OfflineLocalStatus | null
  progress: number
  downloadedBytes: number
  estimatedBytes: number
}

export type CustomRegionInput = {
  name: string
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
  minZoom: number
  maxZoom: number
}

export type OfflineProgress = {
  completed: number
  total: number
  bytes: number
}
