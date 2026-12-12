import { useQueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AUTH_LOGOUT_EVENT, tokenStorage } from '../services/api'
import { authService, type ProfileUpdatePayload } from '../services/authService'
import type { RegisterPayload, User } from '../types'

export type { ProfileUpdatePayload } from '../services/authService'

export interface AuthContextValue {
  user: User | null
  /** True only while the initial session (`/auth/me`) is being restored. */
  isLoading: boolean
  isAdmin: boolean
  login: (email: string, password: string) => Promise<void>
  register: (payload: RegisterPayload) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  updateProfile: (payload: ProfileUpdatePayload) => Promise<User>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function hasStoredSession(): boolean {
  return Boolean(tokenStorage.getAccess() || tokenStorage.getRefresh())
}

export interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(hasStoredSession)

  // Restore the session on mount.
  useEffect(() => {
    if (!hasStoredSession()) return
    let cancelled = false
    authService
      .getMe()
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (!(error instanceof AxiosError) || error.response?.status === 401) {
          tokenStorage.clear()
        }
        setUser(null)
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The Axios interceptor fires this when the session cannot be refreshed.
  useEffect(() => {
    const onForcedLogout = () => {
      setUser(null)
      queryClient.clear()
    }
    window.addEventListener(AUTH_LOGOUT_EVENT, onForcedLogout)
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, onForcedLogout)
  }, [queryClient])

  const login = useCallback(
    async (email: string, password: string): Promise<void> => {
      const tokens = await authService.login({ email, password })
      tokenStorage.set(tokens)
      try {
        const me = await authService.getMe()
        queryClient.clear()
        setUser(me)
      } catch (error: unknown) {
        tokenStorage.clear()
        throw error
      }
    },
    [queryClient],
  )

  const register = useCallback(
    async (payload: RegisterPayload): Promise<void> => {
      await authService.register(payload)
      await login(payload.email, payload.password)
    },
    [login],
  )

  const logout = useCallback(async (): Promise<void> => {
    const refreshToken = tokenStorage.getRefresh()
    if (refreshToken) {
      try {
        await authService.logout(refreshToken)
      } catch {
        // Ignore: the local session is cleared regardless.
      }
    }
    tokenStorage.clear()
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  const refreshUser = useCallback(async (): Promise<void> => {
    const me = await authService.getMe()
    setUser(me)
  }, [])

  const updateProfile = useCallback(async (payload: ProfileUpdatePayload): Promise<User> => {
    const updated = await authService.updateMe(payload)
    setUser(updated)
    // Pages that read the profile via React Query (dashboard, settings) must refetch.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ])
    return updated
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAdmin: user?.is_admin ?? false,
      login,
      register,
      logout,
      refreshUser,
      updateProfile,
    }),
    [user, isLoading, login, register, logout, refreshUser, updateProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** Access the auth state. Must be used inside `<AuthProvider>`. */
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export default AuthProvider
