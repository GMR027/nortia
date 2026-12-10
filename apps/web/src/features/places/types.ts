import type { POICategory } from '../pois/types'

export const MAX_PLACE_PHOTOS = 10
export const MAX_PLACE_TAGS = 10
export const MAX_PHOTO_BYTES = 500 * 1024
export const MAX_PHOTO_DIMENSION = 1600

export type PhotoStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'flagged'
  | 'hidden'

export type PlacePhoto = {
  id: string
  user_id: string
  place_id: string
  bucket_name: string
  object_path: string
  mime_type: string
  size_bytes: number
  caption: string | null
  taken_at: string | null
  status: PhotoStatus
  visibility: 'private' | 'public'
  created_at: string
  deleted_at: string | null
}

export type SavedPlace = {
  id: string
  user_id: string
  name: string
  description: string | null
  category_id: string | null
  tags: string[]
  latitude: number
  longitude: number
  address: string | null
  is_favorite: boolean
  created_at: string
  updated_at: string
  category: POICategory | null
  photos: PlacePhoto[]
}

export type PlaceInput = {
  name: string
  description: string | null
  category_id: string | null
  category_slug: string
  tags: string[]
  latitude: number
  longitude: number
  address: string | null
  is_favorite: boolean
}

export type PendingPhoto = {
  id: string
  blob: Blob
  fileName: string
  mimeType: string
  sizeBytes: number
}

export type PlaceDraftStatus = 'pending' | 'syncing' | 'error'

export type PlaceDraft = {
  id: string
  userId: string
  payload: PlaceInput
  photos: PendingPhoto[]
  status: PlaceDraftStatus
  error: string | null
  createdAt: string
  updatedAt: string
}

export type ReportReason = 'nudity' | 'violence' | 'spam' | 'other'
