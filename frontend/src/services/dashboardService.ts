import { api } from './api'
import type { DashboardStats, InvoiceStatus, RevenuePoint, User, UserUpdatePayload } from '../types'

/** One row of `GET /dashboard/recent`. Decimals are strings. */
export interface RecentInvoice {
  id: number
  invoice_number: string
  client_name: string
  issue_date: string
  due_date: string
  status: InvoiceStatus
  total: string
  currency: string
}

/** One row of `GET /dashboard/status-breakdown` (all four statuses are always present). */
export interface StatusBreakdown {
  status: InvoiceStatus
  count: number
  total: string
}

/** Typed wrappers around the `/dashboard` endpoints and the settings (`/auth/me`) calls. */
export const dashboardService = {
  async getStats(): Promise<DashboardStats> {
    const { data } = await api.get<DashboardStats>('/dashboard/stats')
    return data
  },

  async getRevenue(): Promise<RevenuePoint[]> {
    const { data } = await api.get<RevenuePoint[]>('/dashboard/revenue')
    return data
  },

  async getRecent(): Promise<RecentInvoice[]> {
    const { data } = await api.get<RecentInvoice[]>('/dashboard/recent')
    return data
  },

  async getStatusBreakdown(): Promise<StatusBreakdown[]> {
    const { data } = await api.get<StatusBreakdown[]>('/dashboard/status-breakdown')
    return data
  },

  async getMe(): Promise<User> {
    const { data } = await api.get<User>('/auth/me')
    return data
  },

  async updateMe(payload: UserUpdatePayload): Promise<User> {
    const { data } = await api.put<User>('/auth/me', payload)
    return data
  },
}

export default dashboardService
