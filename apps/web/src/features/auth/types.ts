export type Profile = {
  id: string
  display_name: string | null
  username: string | null
  avatar_url: string | null
  role: 'user' | 'admin' | 'super_admin'
  onboarded_at: string | null
  banned_at: string | null
  ban_expires_at: string | null
}

export type TwoFactorMethod = 'none' | 'email' | 'totp'

export type TotpFactor = {
  id: string
  friendlyName: string | null
  status: 'verified' | 'unverified'
}

export type AuthenticationLevel = {
  currentLevel: string | null
  nextLevel: string | null
}

export type SessionInfo = {
  id: string
  created_at: string | null
  updated_at: string | null
  user_agent: string | null
  ip: string | null
  aal: string | null
  is_current: boolean
}

export type TotpEnrollment = {
  factorId: string
  qrCode: string
  secret: string
}
