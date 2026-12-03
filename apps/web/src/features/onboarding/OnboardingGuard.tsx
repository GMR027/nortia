import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { FullPageLoading } from '../../components/FullPageLoading'

export function OnboardingGuard({ children }: { children: ReactNode }) {
  const { loading, session, isVerified, profile } = useAuth()

  if (loading) return <FullPageLoading />

  if (session && isVerified && profile && !profile.onboarded_at) {
    return <Navigate to="/onboarding" replace />
  }

  return <>{children}</>
}
