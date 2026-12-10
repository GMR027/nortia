import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { FullPageLoading } from '../../components/FullPageLoading'

/**
 * Decide a dónde mandar a una persona antes de entrar a una página privada.
 * En simple: sin cuenta va a entrar; con cuenta sin verificar va a verificar.
 */
export function authGuardRedirect({
  hasSession,
  isVerified,
  pathname,
}: {
  hasSession: boolean
  isVerified: boolean
  pathname: string
}): { to: string; state?: Record<string, unknown> } | null {
  if (!hasSession) {
    return { to: '/login', state: { from: pathname } }
  }

  if (!isVerified) {
    return { to: '/verify' }
  }

  return null
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session, isVerified, user } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoading />

  const redirect = authGuardRedirect({
    hasSession: Boolean(session),
    isVerified,
    pathname: location.pathname,
  })

  if (redirect) {
    return (
      <Navigate
        to={redirect.to}
        state={
          redirect.to === '/verify'
            ? { email: user?.email }
            : redirect.state
        }
        replace
      />
    )
  }

  return <>{children}</>
}
