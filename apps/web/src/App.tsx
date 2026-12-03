import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LocaleGate } from '@nortia/shared/i18n'
import { AuthProvider } from './features/auth/AuthContext'
import { RequireAuth } from './features/auth/RequireAuth'
import { RegisterPage } from './features/auth/pages/RegisterPage'
import { LoginPage } from './features/auth/pages/LoginPage'
import { VerifyPage } from './features/auth/pages/VerifyPage'
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage'
import { OnboardingGuard } from './features/onboarding/OnboardingGuard'
import { OnboardingPage } from './features/onboarding/OnboardingPage'
import { MapPage } from './features/map/MapPage'

export default function App() {
  return (
    <BrowserRouter>
      <LocaleGate>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/map" replace />} />
            <Route
              path="/map"
              element={
                <OnboardingGuard>
                  <MapPage />
                </OnboardingGuard>
              }
            />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/onboarding"
              element={
                <RequireAuth>
                  <OnboardingPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/map" replace />} />
          </Routes>
        </AuthProvider>
      </LocaleGate>
    </BrowserRouter>
  )
}
