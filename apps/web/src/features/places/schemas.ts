import { z } from 'zod'
import { MAX_PLACE_TAGS } from './types'

export const placeTagSchema = z
  .string()
  .trim()
  .min(1, 'tagRequired')
  .max(24, 'tagTooLong')

export const placeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'nameRequired')
    .max(80, 'nameTooLong'),
  description: z
    .string()
    .trim()
    .max(1000, 'descriptionTooLong')
    .transform((value) => value || null),
  category_id: z.string().uuid().nullable(),
  category_slug: z.string().trim().min(1, 'categoryRequired'),
  tags: z.array(placeTagSchema).max(MAX_PLACE_TAGS, 'tagsLimit'),
  latitude: z.number().min(-90, 'coordsRequired').max(90, 'coordsRequired'),
  longitude: z.number().min(-180, 'coordsRequired').max(180, 'coordsRequired'),
  address: z
    .string()
    .trim()
    .max(200, 'addressTooLong')
    .transform((value) => value || null),
  is_favorite: z.boolean(),
})

export type PlaceFormValues = z.input<typeof placeSchema>

export const reportSchema = z.object({
  reason: z.enum(['inappropriate', 'spam', 'copyright', 'other']),
  details: z.string().trim().max(500, 'detailsTooLong'),
})

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const tag of tags) {
    const clean = tag.trim()
    if (!clean || seen.has(clean.toLowerCase())) continue
    seen.add(clean.toLowerCase())
    result.push(clean)
    if (result.length >= MAX_PLACE_TAGS) break
  }

  return result
}

export function firstValidationKey(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'saveError'
}
