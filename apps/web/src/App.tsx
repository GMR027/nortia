import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { LocaleGate } from '@nortia/shared/i18n'
import {
  QUERY_CACHE_BUSTER,
  queryClient,
  queryPersister,
  shouldPersistQuery,
} from './lib/queryClient'
import { QueryCacheReset } from './lib/QueryCacheReset'
import { AuthProvider } from './features/auth/AuthContext'
import { RequireAuth } from './features/auth/RequireAuth'
import { RegisterPage } from './features/auth/pages/RegisterPage'
import { LoginPage } from './features/auth/pages/LoginPage'
import { VerifyPage } from './features/auth/pages/VerifyPage'
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage'
import { TwoFactorPage } from './features/auth/pages/TwoFactorPage'
import { MfaGate } from './features/auth/MfaGate'
import { OnboardingGuard } from './features/onboarding/OnboardingGuard'
import { OnboardingPage } from './features/onboarding/OnboardingPage'
import { MapPage } from './features/map/MapPage'
import { MapProvider } from './features/map/MapContext'
import { NavigationPage } from './features/navigation/NavigationPage'
import { MapPreferencesProvider } from './features/map/MapPreferencesContext'
import { OfflineMapProvider } from './features/offline/OfflineMapContext'
import { NotificationsProvider } from './features/notifications/NotificationsContext'
import { OfflinePlacesProvider } from './features/places/OfflinePlacesContext'
import { PlaceDetailPage } from './features/places/PlaceDetailPage'
import { PlaceFormPage } from './features/places/PlaceFormPage'
import { PlacesListPage } from './features/places/PlacesListPage'
import { POIProvider } from './features/pois/POIContext'
import { RoutePlannerProvider } from './features/routing/RoutePlannerContext'
import { SecurityPage } from './features/security/SecurityPage'
import { ProfilePage } from './features/profile/ProfilePage'
import { DangerZonePage } from './features/settings/DangerZonePage'
import { JunctionViewSettingsPage } from './features/settings/JunctionViewSettingsPage'
import { MarkerSettingsPage } from './features/settings/MarkerSettingsPage'
import { MapSettingsPage } from './features/settings/MapSettingsPage'
import { VehicleSettingsPage } from './features/settings/VehicleSettingsPage'
import { VoiceSettingsPage } from './features/settings/VoiceSettingsPage'
import { OfflineSettingsPage } from './features/settings/OfflineSettingsPage'
import { NotificationsSettingsPage } from './features/settings/NotificationsSettingsPage'
import { AnnouncementsPage } from './features/announcements/AnnouncementsPage'
import { LegalPage } from './features/legal/LegalPage'
import { LegalReacceptanceModal } from './features/legal/LegalReacceptanceModal'
import { WhatsNewPage } from './features/versions/WhatsNewPage'
import { UpdateRequiredModal } from './features/versions/UpdateRequiredModal'
import { TracksPage } from './features/tracks/TracksPage'
import { JunctionViewPreferencesProvider } from './features/navigation/JunctionViewPreferencesContext'

export default function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        buster: QUERY_CACHE_BUSTER,
        dehydrateOptions: {
          shouldDehydrateQuery: shouldPersistQuery,
        },
      }}
    >
      <BrowserRouter>
        <LocaleGate>
          <AuthProvider>
            <QueryCacheReset />
            <NotificationsProvider>
              <OfflineMapProvider>
              <OfflinePlacesProvider>
                <MapPreferencesProvider>
                <MfaGate>
                  <Routes>
                    <Route path="/" element={<Navigate to="/map" replace />} />
                    <Route
                      path="/map"
                      element={
                        <OnboardingGuard>
                          <MapProvider>
                            <POIProvider>
                              <RoutePlannerProvider>
                                <MapPage />
                              </RoutePlannerProvider>
                            </POIProvider>
                          </MapProvider>
                        </OnboardingGuard>
                      }
                    />
                    <Route path="/announcements" element={<AnnouncementsPage />} />
                    <Route path="/whats-new" element={<WhatsNewPage />} />
                    <Route path="/legal/:type" element={<LegalPage />} />
                    <Route
                      path="/navigate"
                      element={
                        <OnboardingGuard>
                          <JunctionViewPreferencesProvider>
                            <NavigationPage />
                          </JunctionViewPreferencesProvider>
                        </OnboardingGuard>
                      }
                    />
                    <Route
                      path="/places"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <PlacesListPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/tracks"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <TracksPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/places/new"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <PlaceFormPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/places/:id/edit"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <PlaceFormPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/places/:id"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <PlaceDetailPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/login/2fa" element={<TwoFactorPage />} />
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
                    <Route path="/settings" element={<Navigate to="/settings/profile" replace />} />
                    <Route
                      path="/settings/profile"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <ProfilePage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/security"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <SecurityPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/map"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <MapSettingsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/navigation"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <JunctionViewPreferencesProvider>
                              <JunctionViewSettingsPage />
                            </JunctionViewPreferencesProvider>
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/marker"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <MarkerSettingsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/voice"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <VoiceSettingsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/offline"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <OfflineSettingsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/vehicle"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <VehicleSettingsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/notifications"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <NotificationsSettingsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings/danger-zone"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <DangerZonePage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route path="*" element={<Navigate to="/map" replace />} />
                  </Routes>
                  <LegalReacceptanceModal />
                  <UpdateRequiredModal />
                </MfaGate>
                </MapPreferencesProvider>
              </OfflinePlacesProvider>
              </OfflineMapProvider>
            </NotificationsProvider>
          </AuthProvider>
        </LocaleGate>
      </BrowserRouter>
    </PersistQueryClientProvider>
  )
}
