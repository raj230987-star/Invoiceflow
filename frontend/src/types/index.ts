// Shared TypeScript types mirroring the InvoiceFlow API.
// Decimal / Numeric columns are serialized by the API as strings.

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue'

export const INVOICE_STATUSES: readonly InvoiceStatus[] = ['draft', 'sent', 'paid', 'overdue']

/** Generic paginated list response. */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

// ---------------------------------------------------------------------------
// Auth / users
// ---------------------------------------------------------------------------

export interface User {
  id: number
  email: string
  full_name: string
  business_name: string | null
  business_address: string | null
  tax_id: string | null
  default_currency: string
  default_tax_rate: string
  payment_terms_days: number
  is_active: boolean
  is_admin: boolean
  created_at: string
  updated_at: string
}

export interface TokenPair {
  access_token: string
  refresh_token: string
  token_type: string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  email: string
  password: string
  full_name: string
  business_name?: string | null
}

export interface RefreshPayload {
  refresh_token: string
}

export interface UserUpdatePayload {
  full_name?: string
  business_name?: string | null
  business_address?: string | null
  tax_id?: string | null
  default_currency?: string
  default_tax_rate?: string | number
  payment_terms_days?: number
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

export interface Client {
  id: number
  user_id: number
  name: string
  email: string
  company: string | null
  phone: string | null
  address: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface ClientInvoiceSummary {
  invoice_count: number
  total_invoiced: string
  outstanding: string
}

export interface ClientDetail extends Client {
  invoice_summary: ClientInvoiceSummary
}

export interface ClientCreatePayload {
  name: string
  email: string
  company?: string | null
  phone?: string | null
  address?: string | null
  notes?: string | null
}

export type ClientUpdatePayload = Partial<ClientCreatePayload>

export interface ClientListParams {
  search?: string
  page?: number
  page_size?: number
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export interface InvoiceItem {
  id: number
  invoice_id: number
  description: string
  quantity: string
  unit_price: string
  amount: string
  position: number
}

export interface Invoice {
  id: number
  user_id: number
  client_id: number
  invoice_number: string
  issue_date: string
  due_date: string
  status: InvoiceStatus
  currency: string
  subtotal: string
  tax_rate: string
  tax_amount: string
  total: string
  notes: string | null
  sent_at: string | null
  paid_at: string | null
  created_at: string
  updated_at: string
  items: InvoiceItem[]
  client?: Client
}

export interface InvoiceItemPayload {
  description: string
  quantity: string | number
  unit_price: string | number
}

export interface InvoiceCreatePayload {
  client_id: number
  issue_date: string
  due_date?: string | null
  tax_rate?: string | number | null
  notes?: string | null
  items: InvoiceItemPayload[]
}

export type InvoiceUpdatePayload = InvoiceCreatePayload

export interface InvoiceStatusUpdatePayload {
  status: InvoiceStatus
}

export interface InvoiceListParams {
  status?: InvoiceStatus
  client_id?: number
  date_from?: string
  date_to?: string
  page?: number
  page_size?: number
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface DashboardStats {
  total_invoiced: string
  total_paid: string
  outstanding: string
  overdue_count: number
  overdue_amount: string
  client_count: number
  currency: string
}

export interface RevenuePoint {
  /** `YYYY-MM` */
  month: string
  paid: string
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export interface AdminStats {
  user_count: number
  active_users: number
  invoice_count: number
  total_invoiced: string
}

export interface AdminUserUpdatePayload {
  is_active: boolean
}

export interface AdminUserListParams {
  search?: string
  page?: number
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Shape of error bodies returned by the API (FastAPI `detail`). */
export interface ApiErrorBody {
  detail?: string | { msg: string; loc?: (string | number)[]; type?: string }[]
}
