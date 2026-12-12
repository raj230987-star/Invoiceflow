import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardService } from '../services/dashboardService'
import type { User, UserUpdatePayload } from '../types'

/** Query keys for the dashboard module. Invalidate `dashboardKeys.all` after invoice changes. */
export const dashboardKeys = {
  all: ['dashboard'] as const,
  stats: ['dashboard', 'stats'] as const,
  revenue: ['dashboard', 'revenue'] as const,
  recent: ['dashboard', 'recent'] as const,
  statusBreakdown: ['dashboard', 'status-breakdown'] as const,
}

/** Key of the current-user profile query (`GET /auth/me`). */
export const meKey = ['me'] as const

export function useDashboardStats() {
  return useQuery({ queryKey: dashboardKeys.stats, queryFn: dashboardService.getStats })
}

export function useRevenue() {
  return useQuery({ queryKey: dashboardKeys.revenue, queryFn: dashboardService.getRevenue })
}

export function useRecentInvoices() {
  return useQuery({ queryKey: dashboardKeys.recent, queryFn: dashboardService.getRecent })
}

export function useStatusBreakdown() {
  return useQuery({ queryKey: dashboardKeys.statusBreakdown, queryFn: dashboardService.getStatusBreakdown })
}

/** Current user's profile, used for the greeting and the settings form. */
export function useCurrentUser() {
  return useQuery({ queryKey: meKey, queryFn: dashboardService.getMe })
}

/** Save business settings via `PUT /auth/me`; refreshes the profile and dashboard (currency may change). */
export function useUpdateSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UserUpdatePayload) => dashboardService.updateMe(payload),
    onSuccess: (user: User) => {
      queryClient.setQueryData(meKey, user)
      void queryClient.invalidateQueries({ queryKey: meKey })
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}
