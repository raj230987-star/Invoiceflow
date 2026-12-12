import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Spinner } from '../ui/Spinner'

export interface ProtectedRouteProps {
  /** Rendered when authenticated; defaults to `<Outlet />` (layout-route usage). */
  children?: ReactNode
}

/** Full-screen spinner shown while the session is being restored. */
export function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center text-brand-600">
      <Spinner size="lg" label="Loading your session" />
    </div>
  )
}

/** Redirects unauthenticated users to `/login`, remembering where they came from in `state.from`. */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) return <AuthLoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <>{children ?? <Outlet />}</>
}

export default ProtectedRoute
