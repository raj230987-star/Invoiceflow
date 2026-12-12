import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { AuthLoadingScreen } from './ProtectedRoute'

export interface AdminRouteProps {
  /** Rendered for admins; defaults to `<Outlet />` (layout-route usage). */
  children?: ReactNode
}

/** Only admins pass; other signed-in users go to `/dashboard`, guests to `/login`. */
export function AdminRoute({ children }: AdminRouteProps) {
  const { user, isAdmin, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) return <AuthLoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (!isAdmin) return <Navigate to="/dashboard" replace />
  return <>{children ?? <Outlet />}</>
}

export default AdminRoute
