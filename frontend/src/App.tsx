import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, type Location } from 'react-router-dom'
import { AdminRoute } from './components/auth/AdminRoute'
import { AuthLoadingScreen, ProtectedRoute } from './components/auth/ProtectedRoute'
import { AppLayout } from './components/layout/AppLayout'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './hooks/useAuth'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { NotFoundPage } from './pages/NotFoundPage'

// Route pages are code-split so the first load only ships the login screen + shell.
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'))
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'))
const ProfilePage = lazy(() => import('./pages/auth/ProfilePage'))
const ClientCreatePage = lazy(() => import('./pages/clients/ClientCreatePage'))
const ClientDetailPage = lazy(() => import('./pages/clients/ClientDetailPage'))
const ClientEditPage = lazy(() => import('./pages/clients/ClientEditPage'))
const ClientsListPage = lazy(() => import('./pages/clients/ClientsListPage'))
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'))
const SettingsPage = lazy(() => import('./pages/dashboard/SettingsPage'))
const InvoiceCreatePage = lazy(() => import('./pages/invoices/InvoiceCreatePage'))
const InvoiceDetailPage = lazy(() => import('./pages/invoices/InvoiceDetailPage'))
const InvoiceEditPage = lazy(() => import('./pages/invoices/InvoiceEditPage'))
const InvoicesListPage = lazy(() => import('./pages/invoices/InvoicesListPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
})

/** Login/register are only for guests; signed-in users go to `state.from` or /dashboard. */
function GuestRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <AuthLoadingScreen />
  if (user) {
    const from = (location.state as { from?: Partial<Location> } | null)?.from
    const target =
      from?.pathname && from.pathname !== '/login' && from.pathname !== '/register'
        ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
        : '/dashboard'
    return <Navigate to={target} replace />
  }
  return <>{children}</>
}

/** Authenticated app shell wired to the auth context. */
function AuthenticatedLayout() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const handleLogout = () => {
    void logout().then(() => navigate('/login', { replace: true }))
  }
  return <AppLayout userName={user?.full_name} isAdmin={isAdmin} onLogout={handleLogout} />
}

export function AppRoutes() {
  return (
    <Suspense fallback={<AuthLoadingScreen />}>
      <Routes>
      {/* Public (guests only) */}
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route
        path="/register"
        element={
          <GuestRoute>
            <RegisterPage />
          </GuestRoute>
        }
      />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* Protected */}
      <Route
        element={
          <ProtectedRoute>
            <AuthenticatedLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/profile" element={<ProfilePage />} />

        <Route path="/clients" element={<ClientsListPage />} />
        <Route path="/clients/new" element={<ClientCreatePage />} />
        <Route path="/clients/:id" element={<ClientDetailPage />} />
        <Route path="/clients/:id/edit" element={<ClientEditPage />} />

        <Route path="/invoices" element={<InvoicesListPage />} />
        <Route path="/invoices/new" element={<InvoiceCreatePage />} />
        <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        <Route path="/invoices/:id/edit" element={<InvoiceEditPage />} />

        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
      </Suspense>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
