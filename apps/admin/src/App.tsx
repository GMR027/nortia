import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { FileText, LifeBuoy, ShieldAlert } from 'lucide-react'
import { AdminAuthProvider } from './features/auth/AdminAuthContext'
import { AdminLoginPage } from './features/auth/AdminLoginPage'
import { AdminLayout } from './features/layout/AdminLayout'
import { OverviewPage } from './features/overview/OverviewPage'
import { UsersPage } from './features/users/UsersPage'
import { AuditPage } from './features/audit/AuditPage'
import { PlaceholderPage } from './features/placeholders/PlaceholderPage'

export default function App() {
  return (
    <BrowserRouter>
      <AdminAuthProvider>
        <Routes>
          <Route path="/login" element={<AdminLoginPage />} />
          <Route element={<AdminLayout />}>
            <Route index element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route
              path="/content"
              element={
                <PlaceholderPage
                  titleKey="content.title"
                  subtitleKey="content.subtitle"
                  emptyTitleKey="content.emptyTitle"
                  emptyBodyKey="content.emptyBody"
                  icon={FileText}
                />
              }
            />
            <Route
              path="/moderation"
              element={
                <PlaceholderPage
                  titleKey="moderation.title"
                  subtitleKey="moderation.subtitle"
                  emptyTitleKey="moderation.emptyTitle"
                  emptyBodyKey="moderation.emptyBody"
                  icon={ShieldAlert}
                />
              }
            />
            <Route
              path="/tickets"
              element={
                <PlaceholderPage
                  titleKey="tickets.title"
                  subtitleKey="tickets.subtitle"
                  emptyTitleKey="tickets.emptyTitle"
                  emptyBodyKey="tickets.emptyBody"
                  icon={LifeBuoy}
                />
              }
            />
            <Route path="/audit" element={<AuditPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </AdminAuthProvider>
    </BrowserRouter>
  )
}
