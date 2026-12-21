import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { offlineStaleTime } from '../../lib/queryClient'
import { supabase } from '../../lib/supabase'
import type { POICategory } from './types'

const osmTagsSchema = z.record(z.string(), z.array(z.string()))

export const categorySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name_es: z.string(),
  name_en: z.string(),
  icon: z.string(),
  sort_order: z.number(),
  osm_tags: osmTagsSchema,
  user_id: z.string().nullable().optional(),
  image_path: z.string().nullable().optional(),
})

export const DEFAULT_ACTIVE_LAYERS = ['gas_station', 'hospital']

/**
 * Copia de las categorías iniciales. Sirve para que el mapa siga mostrando
 * lugares aunque la consulta a Supabase tarde o no esté disponible.
 */
export const FALLBACK_POI_CATEGORIES: POICategory[] = [
  {
    slug: 'gas_station',
    name_es: 'Gasolinera',
    name_en: 'Gas station',
    icon: 'fuel',
    sort_order: 10,
    osm_tags: { amenity: ['fuel'] },
  },
  {
    slug: 'hospital',
    name_es: 'Hospital',
    name_en: 'Hospital',
    icon: 'hospital',
    sort_order: 20,
    osm_tags: { amenity: ['hospital'] },
  },
  {
    slug: 'museum',
    name_es: 'Museo',
    name_en: 'Museum',
    icon: 'landmark',
    sort_order: 30,
    osm_tags: { tourism: ['museum'] },
  },
  {
    slug: 'pharmacy',
    name_es: 'Farmacia',
    name_en: 'Pharmacy',
    icon: 'pill',
    sort_order: 40,
    osm_tags: { amenity: ['pharmacy'] },
  },
  {
    slug: 'restaurant',
    name_es: 'Restaurante',
    name_en: 'Restaurant',
    icon: 'utensils',
    sort_order: 50,
    osm_tags: { amenity: ['restaurant'] },
  },
  {
    slug: 'hotel',
    name_es: 'Hotel',
    name_en: 'Hotel',
    icon: 'bed',
    sort_order: 60,
    osm_tags: { tourism: ['hotel'] },
  },
  {
    slug: 'supermarket',
    name_es: 'Supermercado',
    name_en: 'Supermarket',
    icon: 'shopping-cart',
    sort_order: 70,
    osm_tags: { shop: ['supermarket'] },
  },
  {
    slug: 'bank',
    name_es: 'Banco',
    name_en: 'Bank',
    icon: 'banknote',
    sort_order: 80,
    osm_tags: { amenity: ['bank'] },
  },
  {
    slug: 'park',
    name_es: 'Parque',
    name_en: 'Park',
    icon: 'trees',
    sort_order: 90,
    osm_tags: { leisure: ['park'] },
  },
  {
    slug: 'viewpoint',
    name_es: 'Mirador',
    name_en: 'Viewpoint',
    icon: 'binoculars',
    sort_order: 100,
    osm_tags: { tourism: ['viewpoint'] },
  },
  {
    slug: 'parking',
    name_es: 'Estacionamiento',
    name_en: 'Parking',
    icon: 'square-parking',
    sort_order: 110,
    osm_tags: { amenity: ['parking'] },
  },
  {
    slug: 'ev_charging',
    name_es: 'Recarga EV',
    name_en: 'EV charging',
    icon: 'zap',
    sort_order: 120,
    osm_tags: { amenity: ['charging_station'] },
  },
]

export async function fetchPOICategories(): Promise<POICategory[]> {
  const { data, error } = await supabase
    .from('poi_categories')
    .select(
      'id, slug, name_es, name_en, icon, sort_order, osm_tags, user_id, image_path',
    )
    .is('user_id', null)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })

  if (error || !data?.length) return FALLBACK_POI_CATEGORIES

  const parsed = z.array(categorySchema).safeParse(data)
  return parsed.success ? parsed.data : FALLBACK_POI_CATEGORIES
}

export function usePOICategories() {
  return useQuery({
    queryKey: ['poi-categories'],
    queryFn: fetchPOICategories,
    staleTime: offlineStaleTime(30 * 60_000),
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
  })
}

export function categoryName(
  category: POICategory,
  locale: string,
): string {
  return locale === 'en' ? category.name_en : category.name_es
}
