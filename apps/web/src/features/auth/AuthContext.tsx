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
import { isNativeAndroidShell } from '../../lib/environment'
import { releasePushOnSignOut } from '../notifications/push'
import type {
  AuthenticationLevel,
  Profile,
  SessionInfo,
  TotpEnrollment,
  TotpFactor,
  TwoFactorMethod,
} from './types'

type FriendlyError = { message: string; code?: string | null }

type SignInResult = {
  error: AuthError | null
  profile: Profile | null
  twoFactorMethod: TwoFactorMethod
  requiresTotp: boolean
}

type SignUpResult = {
  error: FriendlyError | null
  user: User | null
  session: Session | null
}

type RegisterResponse = {
  user?: User | null
  session?: Session | null
  error?: FriendlyError
}

type SimpleResult = {
  error: FriendlyError | null
}

type VerifyEmailResult = {
  error: FriendlyError | null
  profile: Profile | null
}

type SecurityState = {
  method: TwoFactorMethod
  factors: TotpFactor[]
  hasRecoveryCodes: boolean
  aal: AuthenticationLevel | null
}

type AuthContextValue = {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  isGuest: boolean
  isVerified: boolean
  twoFactorMethod: TwoFactorMethod
  factors: TotpFactor[]
  hasRecoveryCodes: boolean
  aal: AuthenticationLevel | null
  requiresTotp: boolean
  signIn: (email: string, password: string) => Promise<SignInResult>
  signUp: (
    email: string,
    password: string,
    locale: string,
    acceptedLegal: boolean,
  ) => Promise<SignUpResult>
  signOut: () => Promise<void>
  discardLocalSession: () => Promise<void>
  clearSession: () => void
  resetPassword: (email: string) => Promise<SimpleResult>
  updatePassword: (password: string) => Promise<SimpleResult>
  resendVerification: (email: string) => Promise<SimpleResult>
  refreshProfile: () => Promise<Profile | null>
  refreshSecurity: () => Promise<void>
  enrollTotp: () => Promise<{
    error: FriendlyError | null
    enrollment: TotpEnrollment | null
  }>
  verifyTotp: (factorId: string, code: string) => Promise<SimpleResult>
  unenrollTotp: (factorId: string) => Promise<SimpleResult>
  generateRecoveryCodes: () => Promise<{
    error: FriendlyError | null
    codes: string[]
  }>
  regenerateRecoveryCodes: () => Promise<{
    error: FriendlyError | null
    codes: string[]
  }>
  unenrollRecoveryCodes: () => Promise<SimpleResult>
  getRecoveryCodesStatus: () => Promise<{
    error: FriendlyError | null
    remaining: number
    total: number
  }>
  verifyRecoveryCode: (code: string) => Promise<SimpleResult>
  sendEmailOtp: (email: string) => Promise<SimpleResult>
  verifyEmailOtp: (email: string, token: string) => Promise<VerifyEmailResult>
  setTwoFactorMethod: (method: TwoFactorMethod) => Promise<SimpleResult>
  listSessions: () => Promise<{
    error: FriendlyError | null
    sessions: SessionInfo[]
  }>
  signOutEverywhere: () => Promise<SimpleResult>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const EMPTY_SECURITY: SecurityState = {
  method: 'none',
  factors: [],
  hasRecoveryCodes: false,
  aal: null,
}

function authRedirectUrl(path: string): string {
  const base = isNativeAndroidShell()
    ? import.meta.env.VITE_WEB_URL?.trim() || window.location.origin
    : window.location.origin
  return `${base.replace(/\/+$/, '')}${path}`
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, display_name, username, avatar_url, role, onboarded_at, banned_at, ban_expires_at',
    )
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    // No mostramos esto en la interfaz; es información para desarrollo.
    console.warn('No pudimos cargar el perfil:', error.message)
    return null
  }

  return (data as Profile | null) ?? null
}

function hasActiveBan(profile: Profile | null): boolean {
  if (!profile?.banned_at) return false
  if (!profile.ban_expires_at) return true
  return new Date(profile.ban_expires_at).getTime() > Date.now()
}

async function fetchSecurity(userId: string): Promise<SecurityState> {
  const [settingsResult, factorsResult, aalResult] = await Promise.all([
    supabase
      .from('user_settings')
      .select('two_factor_method')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ])

  const method =
    (settingsResult.data?.two_factor_method as TwoFactorMethod | undefined) ?? 'none'

  const factors: TotpFactor[] = (factorsResult.data?.all ?? [])
    .filter((factor) => factor.factor_type === 'totp')
    .map((factor) => ({
      id: factor.id,
      friendlyName: factor.friendly_name ?? null,
      status: factor.status === 'verified' ? 'verified' : 'unverified',
    }))

  const hasRecoveryCodes = (factorsResult.data?.all ?? []).some(
    (factor) =>
      factor.factor_type === 'recovery_code' && factor.status === 'verified',
  )

  const aal = aalResult.data
    ? {
        currentLevel: aalResult.data.currentLevel,
        nextLevel: aalResult.data.nextLevel,
      }
    : null

  return { method, factors, hasRecoveryCodes, aal }
}

function hasPendingTotp(security: SecurityState): boolean {
  // Manda el factor real, no la preferencia guardada: la base no deja leer los
  // ajustes hasta verificar el segundo paso.
  return security.aal?.nextLevel === 'aal2' && security.aal.currentLevel !== 'aal2'
}

function clearStoredAuthSession() {
  if (typeof window === 'undefined') return

  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('sb-') && key.includes('-auth-token')) {
      window.localStorage.removeItem(key)
    }
  }
}

/**
 * Comprueba contra Auth que el usuario de la sesión guardada siga existiendo.
 * Si no hay red o la petición tarda, conserva la sesión para el modo offline.
 */
async function storedSessionIsValid(): Promise<boolean> {
  const result = await withTimeout(supabase.auth.getUser(), 3_500, null)
  if (!result) return true
  if (!result.error) return Boolean(result.data.user)

  const status = (result.error as { status?: number }).status
  if (status === 401 || status === 403) return false
  if (result.error.code === 'user_not_found') return false
  return true
}

/**
 * Sin internet, algunas llamadas de Supabase pueden quedarse esperando.
 * Ponemos un límite para que el mapa y el resto de la app puedan abrirse
 * con los datos locales en vez de quedarse en "Cargando…".
 */
function withTimeout<T>(
  promise: Promise<T>,
  milliseconds: number,
  fallback: T,
): Promise<T> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value: T) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    const timer = setTimeout(() => finish(fallback), milliseconds)

    promise.then(
      (value) => {
        clearTimeout(timer)
        finish(value)
      },
      () => {
        clearTimeout(timer)
        finish(fallback)
      },
    )
  })
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [security, setSecurity] = useState<SecurityState>(EMPTY_SECURITY)
  const [loading, setLoading] = useState(true)

  const applySession = useCallback(
    async (nextSession: Session | null, active = true) => {
      if (!active) return null

      setSession(nextSession)
      setUser(nextSession?.user ?? null)

      if (!nextSession?.user) {
        setProfile(null)
        setSecurity(EMPTY_SECURITY)
        return null
      }

      const [nextProfile, nextSecurity] = await Promise.all([
        withTimeout(fetchProfile(nextSession.user.id), 3_000, null),
        withTimeout(fetchSecurity(nextSession.user.id), 3_000, EMPTY_SECURITY),
      ])

      if (!active) return null

      if (hasActiveBan(nextProfile)) {
        setProfile(null)
        setSecurity(EMPTY_SECURITY)
        try {
          await supabase.auth.signOut()
        } catch {
          // Si no hay red, igual cerramos la sesión local.
        }
        clearStoredAuthSession()
        return null
      }

      setProfile(nextProfile)
      setSecurity(nextSecurity)
      return { profile: nextProfile, security: nextSecurity }
    },
    [],
  )

  useEffect(() => {
    let active = true

    const initialize = async () => {
      const result = await Promise.race([
        supabase.auth.getSession(),
        new Promise<null>((resolve) => {
          setTimeout(() => resolve(null), 3_500)
        }),
      ])
      let storedSession = result?.data.session ?? null

      if (storedSession && active && !(await storedSessionIsValid())) {
        try {
          await supabase.auth.signOut({ scope: 'local' })
        } catch {
          // Aunque falle el cierre remoto, limpiamos la sesión local.
        }
        clearStoredAuthSession()
        storedSession = null
      }

      await applySession(storedSession, active)
      if (active) setLoading(false)
    }

    void initialize()

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void applySession(nextSession, active).finally(() => {
        if (active) setLoading(false)
      })
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [applySession])

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })

      if (error) {
        return { error, profile: null, twoFactorMethod: 'none', requiresTotp: false }
      }

      const applied = await applySession(data.session)
      const nextProfile = applied?.profile ?? null
      const nextSecurity = applied?.security ?? EMPTY_SECURITY

      return {
        error: null,
        profile: nextProfile,
        twoFactorMethod: nextSecurity.method,
        requiresTotp: hasPendingTotp(nextSecurity),
      }
    },
    [applySession],
  )

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      locale: string,
      acceptedLegal: boolean,
    ): Promise<SignUpResult> => {
      const { data, error } = await supabase.functions.invoke<RegisterResponse>(
        'register',
        {
          body: {
            email,
            password,
            locale,
            accepted_legal: acceptedLegal,
          },
        },
      )

      if (error) {
        return {
          error: {
            message: 'No pudimos crear la cuenta. Inténtalo de nuevo.',
            code: 'register_failed',
          },
          user: null,
          session: null,
        }
      }

      if (data?.error) {
        return { error: data.error, user: null, session: null }
      }

      if (data?.session) {
        try {
          await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          })
        } catch {
          return {
            error: {
              message:
                'La cuenta se creó, pero no pudimos abrir la sesión. Entra con tu correo.',
              code: 'session_failed',
            },
            user: data.user ?? null,
            session: null,
          }
        }
      }

      return {
        error: null,
        user: data?.user ?? null,
        session: data?.session ?? null,
      }
    },
    [],
  )

  const signOut = useCallback(async () => {
    try {
      await releasePushOnSignOut()
      await supabase.auth.signOut({ scope: 'local' })
    } finally {
      clearStoredAuthSession()
      setSession(null)
      setUser(null)
      setProfile(null)
      setSecurity(EMPTY_SECURITY)
    }
  }, [])

  const discardLocalSession = useCallback(async () => {
    try {
      await releasePushOnSignOut()
      await supabase.auth.signOut({ scope: 'local' })
    } finally {
      clearStoredAuthSession()
      setSession(null)
      setUser(null)
      setProfile(null)
      setSecurity(EMPTY_SECURITY)
    }
  }, [])

  const clearSession = useCallback(() => {
    supabase.auth.stopAutoRefresh()
    clearStoredAuthSession()
    setSession(null)
    setUser(null)
    setProfile(null)
    setSecurity(EMPTY_SECURITY)
  }, [])

  const resetPassword = useCallback(async (email: string): Promise<SimpleResult> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: authRedirectUrl('/reset-password'),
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
        emailRedirectTo: authRedirectUrl('/verify'),
      },
    })
    return { error }
  }, [])

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!user?.id) return null
    const nextProfile = await fetchProfile(user.id)
    setProfile(nextProfile)
    return nextProfile
  }, [user?.id])

  const refreshSecurity = useCallback(async () => {
    if (!user?.id) {
      setSecurity(EMPTY_SECURITY)
      return
    }

    const nextSecurity = await fetchSecurity(user.id)
    setSecurity(nextSecurity)
  }, [user?.id])

  const enrollTotp = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Nortia ${Date.now()}`,
    })

    if (error) return { error, enrollment: null }
    if (!data.totp) {
      return {
        error: { message: 'No pudimos preparar la app de autenticación.' },
        enrollment: null,
      }
    }

    return {
      error: null,
      enrollment: {
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      },
    }
  }, [])

  const verifyTotp = useCallback(
    async (factorId: string, code: string): Promise<SimpleResult> => {
      const challenge = await supabase.auth.mfa.challenge({ factorId })
      if (challenge.error) return { error: challenge.error }

      const { error } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code,
      })

      if (!error) await refreshSecurity()
      return { error }
    },
    [refreshSecurity],
  )

  const unenrollTotp = useCallback(
    async (factorId: string): Promise<SimpleResult> => {
      const { error } = await supabase.auth.mfa.unenroll({ factorId })
      if (!error) await refreshSecurity()
      return { error }
    },
    [refreshSecurity],
  )

  const generateRecoveryCodes = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.recoveryCodes.generate({
      friendlyName: 'Códigos de respaldo',
    })

    if (!error) await refreshSecurity()
    return { error, codes: data?.codes ?? [] }
  }, [refreshSecurity])

  const regenerateRecoveryCodes = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.recoveryCodes.regenerate()

    if (!error) await refreshSecurity()
    return { error, codes: data?.codes ?? [] }
  }, [refreshSecurity])

  const unenrollRecoveryCodes = useCallback(async (): Promise<SimpleResult> => {
    const { error } = await supabase.auth.mfa.recoveryCodes.unenroll()
    if (!error) await refreshSecurity()
    return { error }
  }, [refreshSecurity])

  const getRecoveryCodesStatus = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.recoveryCodes.getStatus()
    return {
      error,
      remaining: data?.remaining ?? 0,
      total: data?.total ?? 0,
    }
  }, [])

  const verifyRecoveryCode = useCallback(
    async (code: string): Promise<SimpleResult> => {
      const { error } = await supabase.auth.mfa.recoveryCodes.verify({ code })

      if (!error) {
        await supabase.auth.refreshSession()
        await refreshSecurity()
      }

      return { error }
    },
    [refreshSecurity],
  )

  const sendEmailOtp = useCallback(async (email: string): Promise<SimpleResult> => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
      },
    })
    return { error }
  }, [])

  const verifyEmailOtp = useCallback(
    async (email: string, token: string): Promise<VerifyEmailResult> => {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'email',
      })

      if (error) return { error, profile: null }

      const nextProfile = data.user ? await fetchProfile(data.user.id) : null
      setSession(data.session)
      setUser(data.user)
      setProfile(nextProfile)

      if (data.user) {
        const nextSecurity = await fetchSecurity(data.user.id)
        setSecurity(nextSecurity)
      }

      return { error: null, profile: nextProfile }
    },
    [],
  )

  const setTwoFactorMethod = useCallback(
    async (method: TwoFactorMethod): Promise<SimpleResult> => {
      if (!user?.id) {
        return { error: { message: 'Tu sesión terminó. Entra de nuevo para seguir.' } }
      }

      const { error } = await supabase
        .from('user_settings')
        .update({ two_factor_method: method })
        .eq('user_id', user.id)

      if (!error) {
        setSecurity((current) => ({ ...current, method }))
      }

      return { error }
    },
    [user?.id],
  )

  const listSessions = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_my_sessions')

    return {
      error,
      sessions: (data ?? []) as SessionInfo[],
    }
  }, [])

  const signOutEverywhere = useCallback(async (): Promise<SimpleResult> => {
    await releasePushOnSignOut()
    const { error } = await supabase.auth.signOut({ scope: 'global' })
    if (!error) {
      clearStoredAuthSession()
      setSession(null)
      setUser(null)
      setProfile(null)
      setSecurity(EMPTY_SECURITY)
    }
    return { error }
  }, [])

  const isGuest = !session
  const isVerified = Boolean(user?.email_confirmed_at)
  const requiresTotp = Boolean(session && hasPendingTotp(security))

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      loading,
      isGuest,
      isVerified,
      twoFactorMethod: security.method,
      factors: security.factors,
      hasRecoveryCodes: security.hasRecoveryCodes,
      aal: security.aal,
      requiresTotp,
      signIn,
      signUp,
      signOut,
      discardLocalSession,
      clearSession,
      resetPassword,
      updatePassword,
      resendVerification,
      refreshProfile,
      refreshSecurity,
      enrollTotp,
      verifyTotp,
      unenrollTotp,
      generateRecoveryCodes,
      regenerateRecoveryCodes,
      unenrollRecoveryCodes,
      getRecoveryCodesStatus,
      verifyRecoveryCode,
      sendEmailOtp,
      verifyEmailOtp,
      setTwoFactorMethod,
      listSessions,
      signOutEverywhere,
    }),
    [
      session,
      user,
      profile,
      loading,
      isGuest,
      isVerified,
      security.method,
      security.factors,
      security.hasRecoveryCodes,
      security.aal,
      requiresTotp,
      signIn,
      signUp,
      signOut,
      discardLocalSession,
      clearSession,
      resetPassword,
      updatePassword,
      resendVerification,
      refreshProfile,
      refreshSecurity,
      enrollTotp,
      verifyTotp,
      unenrollTotp,
      generateRecoveryCodes,
      regenerateRecoveryCodes,
      unenrollRecoveryCodes,
      getRecoveryCodesStatus,
      verifyRecoveryCode,
      sendEmailOtp,
      verifyEmailOtp,
      setTwoFactorMethod,
      listSessions,
      signOutEverywhere,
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
