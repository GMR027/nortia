import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { AdminProfile } from '../../lib/types'

type AdminAuthContextValue = {
  session: Session | null
  user: User | null
  profile: AdminProfile | null
  loading: boolean
  error: string | null
  clearError: () => void
  /** La cuenta usa app de autenticación y falta escribir el código. */
  mfaPending: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  verifyMfa: (code: string) => Promise<string | null>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<AdminProfile | null>
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null)

async function fetchAdminProfile(userId: string): Promise<AdminProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id,display_name,username,role,is_admin,is_premium',
    )
    .eq('id', userId)
    .maybeSingle()

  if (error) return null
  return (data as AdminProfile | null) ?? null
}

/** ¿La sesión tiene un segundo factor sin verificar? La base no la deja pasar. */
async function needsMfa(): Promise<boolean> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<AdminProfile | null>(null)
  const [mfaPending, setMfaPending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const applySession = useCallback(
    async (nextSession: Session | null) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)

      if (!nextSession?.user) {
        setProfile(null)
        setMfaPending(false)
        return null
      }

      if (await needsMfa()) {
        setProfile(null)
        setMfaPending(true)
        return null
      }
      setMfaPending(false)

      const nextProfile = await fetchAdminProfile(nextSession.user.id)
      if (!nextProfile?.is_admin) {
        setProfile(null)
        setError('login.forbidden')
        await supabase.auth.signOut()
        return null
      }

      setProfile(nextProfile)
      return nextProfile
    },
    [],
  )

  useEffect(() => {
    let active = true

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      await applySession(data.session)
      if (active) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        window.setTimeout(() => {
          if (active) void applySession(nextSession)
        }, 0)
      },
    )

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [applySession])

  const signIn = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      setError(null)
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({ email, password })

      if (loginError || !data.session) {
        return 'login.error'
      }

      const nextProfile = await applySession(data.session)
      if (!nextProfile) {
        return (await needsMfa()) ? null : 'login.forbidden'
      }
      return null
    },
    [applySession],
  )

  const verifyMfa = useCallback(
    async (code: string): Promise<string | null> => {
      setError(null)

      if (/^\d{6}$/.test(code)) {
        const { data: factors } = await supabase.auth.mfa.listFactors()
        const factor = factors?.totp.find((item) => item.status === 'verified')
        if (!factor) return 'login.mfaError'
        const { error: verifyError } =
          await supabase.auth.mfa.challengeAndVerify({
            factorId: factor.id,
            code,
          })
        if (verifyError) return 'login.mfaError'
      } else {
        const { error: recoveryError } =
          await supabase.auth.mfa.recoveryCodes.verify({ code })
        if (recoveryError) return 'login.mfaError'
      }

      const { data } = await supabase.auth.getSession()
      const nextProfile = await applySession(data.session)
      return nextProfile ? null : 'login.forbidden'
    },
    [applySession],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setProfile(null)
    setMfaPending(false)
    setError(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!user) return null
    const next = await fetchAdminProfile(user.id)
    setProfile(next?.is_admin ? next : null)
    return next
  }, [user])

  const value = useMemo(
    () => ({
      session,
      user,
      profile,
      loading,
      error,
      clearError: () => setError(null),
      mfaPending,
      signIn,
      verifyMfa,
      signOut,
      refreshProfile,
    }),
    [error, loading, profile, refreshProfile, session, mfaPending, signIn, verifyMfa, signOut, user],
  )

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  )
}

export function useAdminAuth(): AdminAuthContextValue {
  const context = useContext(AdminAuthContext)
  if (!context) {
    throw new Error('useAdminAuth debe usarse dentro de AdminAuthProvider')
  }
  return context
}
