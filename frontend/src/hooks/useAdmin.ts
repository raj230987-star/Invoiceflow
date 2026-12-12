import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { adminService, type AdminUser, type AdminUsersQuery } from '../services/adminService'
import type { AdminStats, Page } from '../types'

/** React Query keys for the admin module (all start with `'admin'`). */
export const adminKeys = {
  all: ['admin'] as const,
  stats: () => ['admin', 'stats'] as const,
  usersAll: () => ['admin', 'users'] as const,
  users: (params: AdminUsersQuery) => ['admin', 'users', params] as const,
}

/** Platform-wide statistics for the admin dashboard. */
export function useAdminStats() {
  return useQuery<AdminStats>({
    queryKey: adminKeys.stats(),
    queryFn: () => adminService.getStats(),
  })
}

/** Paginated, searchable user list. Keeps the previous page visible while loading. */
export function useAdminUsers(params: AdminUsersQuery) {
  return useQuery<Page<AdminUser>>({
    queryKey: adminKeys.users(params),
    queryFn: () => adminService.listUsers(params),
    placeholderData: keepPreviousData,
  })
}

interface UpdateUserVariables {
  id: number
  is_active: boolean
}

interface UpdateUserContext {
  previous: [QueryKey, Page<AdminUser> | undefined][]
}

/**
 * Activate/deactivate a user with an optimistic update of every cached user
 * list; the cache is rolled back if the API rejects the change.
 */
export function useUpdateAdminUser() {
  const queryClient = useQueryClient()
  return useMutation<AdminUser, Error, UpdateUserVariables, UpdateUserContext>({
    mutationFn: ({ id, is_active }) => adminService.updateUser(id, { is_active }),
    onMutate: async ({ id, is_active }) => {
      await queryClient.cancelQueries({ queryKey: adminKeys.usersAll() })
      const previous = queryClient.getQueriesData<Page<AdminUser>>({ queryKey: adminKeys.usersAll() })
      queryClient.setQueriesData<Page<AdminUser>>({ queryKey: adminKeys.usersAll() }, (old) =>
        old
          ? { ...old, items: old.items.map((u) => (u.id === id ? { ...u, is_active } : u)) }
          : old,
      )
      return { previous }
    },
    onError: (_error, _variables, context) => {
      context?.previous.forEach(([key, data]) => {
        queryClient.setQueryData(key, data)
      })
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all })
    },
  })
}
