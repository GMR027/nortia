import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { AuthError, Session, User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { Profile } from './types'

type SignInResult = {
  error: AuthError | null
  profile: Profile | null
}

type SignUpResult = {
  error: AuthError | null
  user: User | null
  session: Session | null
}

type SimpleResult = {
  error: AuthError | null
}

type AuthContextValue = {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  isGuest: boolean
  isVerified: boolean
  signIn: (email: string, password: string) => Promise<SignInResult>
  signUp: (email: string, password: string, locale: string) => Promise<SignUpResult>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<SimpleResult>
  updatePassword: (password: string) => Promise<SimpleResult>
  resendVerification: (email: string) => Promise<SimpleResult>
  refreshProfile: () => Promise<Profile | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name, role, onboarded_at')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      // No mostramos esto en la interfaz; es información para desarrollo.
      console.warn('No pudimos cargar el perfil:', error.message)
      return null
    }

    return (data as Profile | null) ?? null
  }, [])

  useEffect(() => {
    let active = true

    const initialize = async () => {
      const { data } = await supabase.auth.getSession()
      if (!active) return

      setSession(data.session)
      setUser(data.session?.user ?? null)

      if (data.session?.user) {
        const nextProfile = await fetchProfile(data.session.user.id)
        if (!active) return
        setProfile(nextProfile)
      }

      setLoading(false)
    }

    void initialize()

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return

      setSession(nextSession)
      setUser(nextSession?.user ?? null)

      if (!nextSession?.user) {
        setProfile(null)
        setLoading(false)
        return
      }

      void fetchProfile(nextSession.user.id).then((nextProfile) => {
        if (!active) return
        setProfile(nextProfile)
        setLoading(false)
      })
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [fetchProfile])

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })

      if (error) {
        return { error, profile: null }
      }

      const nextProfile = data.user ? await fetchProfile(data.user.id) : null
      setProfile(nextProfile)

      return { error: null, profile: nextProfile }
    },
    [fetchProfile],
  )

  const signUp = useCallback(
    async (email: string, password: string, locale: string): Promise<SignUpResult> => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/verify`,
          data: { locale },
        },
      })

      return {
        error,
        user: data.user,
        session: data.session,
      }
    },
    [],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setProfile(null)
  }, [])

  const resetPassword = useCallback(async (email: string): Promise<SimpleResult> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return { error }
  }, [])

  const updatePassword = useCallback(async (password: string): Promise<SimpleResult> => {
    const { error } = await supabase.auth.updateUser({ password })
    return { error }
  }, [])

  const resendVerification = useCallback(async (email: string): Promise<SimpleResult> => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/verify`,
      },
    })
    return { error }
  }, [])

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!user?.id) return null

    const nextProfile = await fetchProfile(user.id)
    setProfile(nextProfile)
    return nextProfile
  }, [fetchProfile, user?.id])

  const isGuest = !session
  const isVerified = Boolean(user?.email_confirmed_at)

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      loading,
      isGuest,
      isVerified,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      resendVerification,
      refreshProfile,
    }),
    [
      session,
      user,
      profile,
      loading,
      isGuest,
      isVerified,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      resendVerification,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>.')
  }
  return context
}
