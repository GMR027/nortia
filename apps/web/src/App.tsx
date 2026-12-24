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
import { ParkingProvider } from './features/parking/ParkingContext'
import { OfflinePlacesProvider } from './features/places/OfflinePlacesContext'
import { PlaceDetailPage } from './features/places/PlaceDetailPage'
import { PlaceFormPage } from './features/places/PlaceFormPage'
import { PlaceMarkersPage } from './features/places/PlaceMarkersPage'
import { PlacesListPage } from './features/places/PlacesListPage'
import { POIProvider } from './features/pois/POIContext'
import { RoutePlannerProvider } from './features/routing/RoutePlannerContext'
import { SecurityPage } from './features/security/SecurityPage'
import { ProfilePage } from './features/profile/ProfilePage'
import { SettingsLayout } from './features/settings/SettingsLayout'
import { PerformanceSettingsPage } from './features/settings/PerformanceSettingsPage'
import { AccessibilitySettingsPage } from './features/settings/AccessibilitySettingsPage'
import { StorageSettingsPage } from './features/settings/StorageSettingsPage'
import { PrivacySettingsPage } from './features/settings/PrivacySettingsPage'
import { LegalSettingsPage } from './features/settings/LegalSettingsPage'
import { AboutSettingsPage } from './features/settings/AboutSettingsPage'
import { CreditsSettingsPage } from './features/settings/CreditsSettingsPage'
import { DangerZonePage } from './features/settings/DangerZonePage'
import { JunctionViewSettingsPage } from './features/settings/JunctionViewSettingsPage'
import { MarkerSettingsPage } from './features/settings/MarkerSettingsPage'
import { MapSettingsPage } from './features/settings/MapSettingsPage'
import { VehicleSettingsPage } from './features/settings/VehicleSettingsPage'
import { VoiceSettingsPage } from './features/settings/VoiceSettingsPage'
import { OfflineSettingsPage } from './features/settings/OfflineSettingsPage'
import { RoutePacksSettingsPage } from './features/settings/RoutePacksSettingsPage'
import { NotificationsSettingsPage } from './features/settings/NotificationsSettingsPage'
import { AnnouncementsPage } from './features/announcements/AnnouncementsPage'
import { LegalPage } from './features/legal/LegalPage'
import { LegalReacceptanceModal } from './features/legal/LegalReacceptanceModal'
import { WhatsNewPage } from './features/versions/WhatsNewPage'
import { UpdateRequiredModal } from './features/versions/UpdateRequiredModal'
import { TracksPage } from './features/tracks/TracksPage'
import { TrackRecordPage } from './features/tracks/TrackRecordPage'
import { TrackImportPage } from './features/tracks/TrackImportPage'
import { TrackDetailPage } from './features/tracks/TrackDetailPage'
import { SupportPage } from './features/support/SupportPage'
import { SupportTicketsPage } from './features/support/SupportTicketsPage'
import { JunctionViewPreferencesProvider } from './features/navigation/JunctionViewPreferencesContext'
import { UserPreferencesProvider } from './features/settings/UserPreferencesContext'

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
            <UserPreferencesProvider>
            <QueryCacheReset />
            <NotificationsProvider>
              <OfflineMapProvider>
              <OfflinePlacesProvider>
                <MapPreferencesProvider>
                <ParkingProvider>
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
                      path="/support"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <SupportPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/support/tickets"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <SupportTicketsPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/support/inbox"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <SupportTicketsPage team />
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
                      path="/tracks/record"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <TrackRecordPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/tracks/import"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <TrackImportPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/tracks/:id"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <TrackDetailPage />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/places/markers"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <PlaceMarkersPage />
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
                    <Route
                      path="/settings"
                      element={
                        <RequireAuth>
                          <OnboardingGuard>
                            <SettingsLayout />
                          </OnboardingGuard>
                        </RequireAuth>
                      }
                    >
                      <Route
                        index
                        element={<Navigate to="profile" replace />}
                      />
                      <Route path="profile" element={<ProfilePage />} />
                      <Route path="security" element={<SecurityPage />} />
                      <Route
                        path="notifications"
                        element={<NotificationsSettingsPage />}
                      />
                      <Route
                        path="navigation"
                        element={
                          <Navigate to="/settings/navigation/view" replace />
                        }
                      />
                      <Route
                        path="navigation/view"
                        element={
                          <JunctionViewPreferencesProvider>
                            <JunctionViewSettingsPage />
                          </JunctionViewPreferencesProvider>
                        }
                      />
                      <Route
                        path="marker"
                        element={
                          <Navigate to="/settings/navigation/marker" replace />
                        }
                      />
                      <Route
                        path="navigation/marker"
                        element={<MarkerSettingsPage />}
                      />
                      <Route path="vehicle" element={<VehicleSettingsPage />} />
                      <Route path="map" element={<MapSettingsPage />} />
                      <Route path="voice" element={<VoiceSettingsPage />} />
                      <Route path="offline" element={<OfflineSettingsPage />} />
                      <Route
                        path="route-packs"
                        element={<RoutePacksSettingsPage />}
                      />
                      <Route path="storage" element={<StorageSettingsPage />} />
                      <Route
                        path="performance"
                        element={<PerformanceSettingsPage />}
                      />
                      <Route
                        path="accessibility"
                        element={<AccessibilitySettingsPage />}
                      />
                      <Route path="privacy" element={<PrivacySettingsPage />} />
                      <Route path="legal" element={<LegalSettingsPage />} />
                      <Route path="about" element={<AboutSettingsPage />} />
                      <Route path="credits" element={<CreditsSettingsPage />} />
                      <Route path="danger-zone" element={<DangerZonePage />} />
                    </Route>
                    <Route path="*" element={<Navigate to="/map" replace />} />
                  </Routes>
                  <LegalReacceptanceModal />
                  <UpdateRequiredModal />
                </MfaGate>
                </ParkingProvider>
                </MapPreferencesProvider>
              </OfflinePlacesProvider>
              </OfflineMapProvider>
            </NotificationsProvider>
            </UserPreferencesProvider>
          </AuthProvider>
        </LocaleGate>
      </BrowserRouter>
    </PersistQueryClientProvider>
  )
}
