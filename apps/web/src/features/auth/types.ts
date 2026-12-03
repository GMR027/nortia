export type Profile = {
  id: string
  display_name: string | null
  role: 'user' | 'admin'
  onboarded_at: string | null
}
