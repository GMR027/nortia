import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { FullPageLoading } from '../../components/FullPageLoading'

/**
 * Evita que una sesión a medio verificar (solo contraseña) use la app.
 * En simple: si falta el segundo paso, llevamos a la pantalla del código.
 */
export function MfaGate({ children }: { children: ReactNode }) {
  const { loading, session, requiresTotp } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoading />

  if (
    session &&
    requiresTotp &&
    location.pathname !== '/login/2fa'
  ) {
    return <Navigate to="/login/2fa?method=totp" replace />
  }

  return <>{children}</>
}
