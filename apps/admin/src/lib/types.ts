export type AdminRole = 'user' | 'admin' | 'super_admin'

export type AdminProfile = {
  id: string
  display_name: string | null
  username: string | null
  role: AdminRole
  is_admin: boolean
  is_premium: boolean
}

export type AdminOverview = {
  total_users: number
  active_7d: number
  places: number
  photos: number
  tracks: number
  open_tickets: number
}

export type AdminUserRow = {
  user_id: string
  email: string | null
  username: string | null
  display_name: string | null
  is_premium: boolean
  role: AdminRole
  is_admin: boolean
  created_at: string
  last_sign_in_at: string | null
  banned_at: string | null
  ban_expires_at: string | null
  ban_reason: string | null
  is_banned: boolean
}

export type AdminUserDetail = {
  id: string
  email: string | null
  display_name: string | null
  username: string | null
  role: AdminRole
  is_admin: boolean
  is_premium: boolean
  created_at: string
  last_sign_in_at: string | null
  onboarded_at: string | null
  banned_at: string | null
  ban_expires_at: string | null
  ban_reason: string | null
  is_banned: boolean
  places: number
  photos: number
  tracks: number
  open_tickets: number
}

export type AuditRow = {
  id: string
  admin_email: string | null
  action: string
  entity_type: string
  entity_id: string | null
  details: Record<string, unknown>
  created_at: string
}

export type ClientErrorRow = {
  id: string
  app: 'web' | 'admin' | 'android'
  version: string
  message: string
  stack: string
  screen: string
  occurrences: number
  first_seen_at: string
  last_seen_at: string
  resolved_at: string | null
}

export type LegalDocumentType =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'legal_notice'

export type LegalDocumentRow = {
  id: string
  type: LegalDocumentType
  version: string
  title_es: string
  title_en: string
  content_es: string
  content_en: string
  effective_at: string
  is_active: boolean
  requires_reacceptance: boolean
  created_at: string
  updated_at: string
}

export type NoticeSeverity = 'info' | 'warning' | 'critical'

export type NoticeRow = {
  id: string
  title_es: string
  title_en: string
  body_es: string
  body_en: string
  severity: NoticeSeverity
  link_url: string | null
  starts_at: string
  ends_at: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type AppVersionRow = {
  id: string
  version: string
  notes_es: string | null
  notes_en: string | null
  changelog_md: string | null
  changelog_md_en: string | null
  is_stable: boolean
  released_at: string
  created_at: string
  android_version_code?: number | null
  android_apk_path?: string | null
  android_apk_sha256?: string | null
  android_apk_size_bytes?: number | null
}

export type OfflineRegionRow = {
  id: string
  slug: string
  name_es: string
  name_en: string
  country_code: string
  version: string
  size_bytes: number
  source_url: string | null
  min_zoom: number
  max_zoom: number
  min_lng: number
  min_lat: number
  max_lng: number
  max_lat: number
  is_active: boolean
  owner_id: string | null
  created_at: string
}

export type PoiCategoryRow = {
  id: string
  slug: string
  name_es: string
  name_en: string
  icon: string
  sort_order: number
  is_active: boolean
  created_at: string
}

export type PhotoStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'flagged'
  | 'hidden'

export type PhotoVisibility = 'private' | 'public'

export type AdminPhotoRow = {
  id: string
  user_id: string
  place_id: string
  bucket_name: string
  object_path: string
  mime_type: string
  size_bytes: number
  status: PhotoStatus
  visibility: PhotoVisibility
  created_at: string
  place: { name: string } | null
  reports: Array<{ id: string; status: string; resolved_at: string | null }>
}

export type PhotoReportRow = {
  id: string
  photo_id: string
  reporter_id: string
  reason: string
  details: string | null
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed'
  created_at: string
  resolved_at: string | null
  photo: {
    id: string
    status: PhotoStatus
    bucket_name: string
    object_path: string
    place: { name: string } | null
  } | null
}

export type SupportTicketRow = {
  id: string
  ticket_number: number
  user_id: string
  subject: string
  description: string
  category: string
  priority: 'low' | 'normal' | 'high'
  status:
    | 'open'
    | 'in_progress'
    | 'waiting_user'
    | 'resolved'
    | 'closed'
  assigned_to: string | null
  admin_notes: string | null
  admin_notes_at: string | null
  attachment_bucket: string | null
  attachment_path: string | null
  attachment_name: string | null
  attachment_mime_type: string | null
  attachment_size_bytes: number | null
  created_at: string
  updated_at: string
  closed_at: string | null
}

export type AdminOption = {
  id: string
  username: string | null
  display_name: string | null
  role: AdminRole
}
