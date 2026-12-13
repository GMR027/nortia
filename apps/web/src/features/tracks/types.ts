export type TrackMode = 'walk' | 'bike' | 'car' | 'truck' | 'ebike'

export type TrackElevationPoint = {
  lng: number
  lat: number
  ele: number | null
  d: number
  t?: string | null
}

export type LocalTrackStatus = 'pending' | 'syncing' | 'failed'

export type LocalTrack = {
  id: string
  userId: string
  name: string
  mode: TrackMode
  startedAt: string
  endedAt: string
  distanceM: number
  ascentM: number
  durationS: number
  points: Array<[number, number]>
  elevationProfile: TrackElevationPoint[]
  status: LocalTrackStatus
  error: string | null
  createdAt: string
  updatedAt: string
}

export type ServerTrack = {
  id: string
  name: string | null
  mode: TrackMode
  started_at: string
  ended_at: string | null
  distance_m: number | null
  ascent_m: number
  duration_s: number | null
  elevation_profile: TrackElevationPoint[] | null
  created_at: string
}

export type RecordedTrack = {
  startedAt: string
  endedAt: string
  distanceM: number
  ascentM: number
  durationS: number
  points: Array<[number, number]>
  elevationProfile: TrackElevationPoint[]
}
