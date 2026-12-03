import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { FullPageLoading } from '../../components/FullPageLoading'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session, isVerified, user } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoading />

  if (!session) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (!isVerified) {
    return <Navigate to="/verify" state={{ email: user?.email }} replace />
  }

  return <>{children}</>
}
