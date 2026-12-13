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
