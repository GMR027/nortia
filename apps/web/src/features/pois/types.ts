export type BBox = [west: number, south: number, east: number, north: number]

export type POICategory = {
  id?: string
  slug: string
  name_es: string
  name_en: string
  icon: string
  sort_order: number
  osm_tags: Record<string, string[]>
  /** Nulo o ausente en las categorías globales; dueño en los marcadores personales. */
  user_id?: string | null
  /** Ruta privada de la imagen del marcador en el bucket markers. */
  image_path?: string | null
}

export type POI = {
  id: string
  osmType: 'node' | 'way' | 'relation'
  osmId: number
  category: string
  longitude: number
  latitude: number
  tags: Record<string, string>
}

export type POIRequestResult = {
  pois: POI[]
  endpoint: string
}
