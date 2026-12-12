import type { AdminStats, AdminUserListParams, AdminUserUpdatePayload, Page } from '../types'
import { api } from './api'

/** A user as returned by the admin API (`AdminUserResponse`). */
export interface AdminUser {
  id: number
  email: string
  full_name: string
  business_name: string | null
  is_active: boolean
  is_admin: boolean
  created_at: string
  invoice_count: number
  client_count: number
}

/** Query params for `GET /admin/users`. */
export interface AdminUsersQuery extends AdminUserListParams {
  page_size?: number
}

/** Drop empty values so they are not sent as `?search=`. */
function cleanParams(params: AdminUsersQuery): AdminUsersQuery {
  const cleaned: AdminUsersQuery = {}
  const search = params.search?.trim()
  if (search) cleaned.search = search
  if (params.page !== undefined) cleaned.page = params.page
  if (params.page_size !== undefined) cleaned.page_size = params.page_size
  return cleaned
}

export const adminService = {
  /** List all users with invoice/client counts. */
  async listUsers(params: AdminUsersQuery = {}): Promise<Page<AdminUser>> {
    const { data } = await api.get<Page<AdminUser>>('/admin/users', { params: cleanParams(params) })
    return data
  },

  /** Activate or deactivate a user. */
  async updateUser(id: number, payload: AdminUserUpdatePayload): Promise<AdminUser> {
    const { data } = await api.put<AdminUser>(`/admin/users/${id}`, payload)
    return data
  },

  /** Platform-wide statistics. */
  async getStats(): Promise<AdminStats> {
    const { data } = await api.get<AdminStats>('/admin/stats')
    return data
  },
}

export default adminService
