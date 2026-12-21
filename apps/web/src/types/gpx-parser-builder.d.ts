declare module 'gpx-parser-builder' {
  export type GpxWaypoint = {
    $: {
      lat: string | number
      lon: string | number
    }
    ele?: string | number
    time?: Date | string
    name?: string
  }

  export type GpxTrackSegment = {
    trkpt?: GpxWaypoint | GpxWaypoint[]
  }

  export type GpxTrack = {
    name?: string
    type?: string
    trkseg?: GpxTrackSegment | GpxTrackSegment[]
  }

  export type GpxMetadata = {
    name?: string
    time?: Date | string
  }

  export type GpxObject = {
    name?: string
    time?: Date | string
    trkseg?: GpxTrackSegment | GpxTrackSegment[]
  }

  export default class GPX {
    metadata?: GpxMetadata
    trk?: GpxTrack[]
    wpt?: GpxWaypoint[]

    constructor(object: {
      metadata?: GpxMetadata
      trk?: GpxTrack[]
      wpt?: GpxWaypoint[]
      attributes?: Record<string, string>
    })

    static parse(
      input: string,
      options?: Record<string, unknown>,
    ): GPX | null

    toString(options?: Record<string, unknown>): string
  }
}
