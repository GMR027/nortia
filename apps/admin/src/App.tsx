import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AdminAuthProvider } from './features/auth/AdminAuthContext'
import { AdminLoginPage } from './features/auth/AdminLoginPage'
import { AdminLayout } from './features/layout/AdminLayout'
import { OverviewPage } from './features/overview/OverviewPage'
import { UsersPage } from './features/users/UsersPage'
import { AuditPage } from './features/audit/AuditPage'
import { ErrorsPage } from './features/errors/ErrorsPage'
import { ContentPage } from './features/content/ContentPage'
import { ModerationPage } from './features/moderation/ModerationPage'
import { TicketsPage } from './features/tickets/TicketsPage'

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
            <Route path="/content" element={<ContentPage />} />
            <Route path="/moderation" element={<ModerationPage />} />
            <Route path="/tickets" element={<TicketsPage />} />
            <Route path="/audit" element={<AuditPage />} />
            <Route path="/errors" element={<ErrorsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </AdminAuthProvider>
    </BrowserRouter>
  )
}
