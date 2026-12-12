import { http, HttpResponse } from 'msw'
import type { DashboardStats, Invoice, Page, RevenuePoint, TokenPair, User } from '../../types'
import type { InvoiceListItem } from '../../services/invoiceService'
import type { RecentInvoice, StatusBreakdown } from '../../services/dashboardService'

/** Matches the API on any origin (axios uses a relative `/api/v1` base URL in tests). */
export const apiUrl = (path: string) => `*/api/v1${path}`

export const testUser: User = {
  id: 1,
  email: 'owner@example.com',
  full_name: 'Olivia Owner',
  business_name: 'Owner Studio',
  business_address: null,
  tax_id: null,
  default_currency: 'USD',
  default_tax_rate: '0.00',
  payment_terms_days: 14,
  is_active: true,
  is_admin: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

export const tokens: TokenPair = {
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  token_type: 'bearer',
}

function listItem(overrides: Partial<InvoiceListItem>): InvoiceListItem {
  return {
    id: 1,
    user_id: 1,
    client_id: 1,
    client_name: 'Acme Corp',
    invoice_number: 'INV-0001',
    issue_date: '2026-03-01',
    due_date: '2026-03-15',
    status: 'draft',
    currency: 'USD',
    subtotal: '100.00',
    tax_rate: '0.00',
    tax_amount: '0.00',
    total: '100.00',
    notes: null,
    sent_at: null,
    paid_at: null,
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

export const invoiceRows: InvoiceListItem[] = [
  listItem({ id: 1, invoice_number: 'INV-0001', status: 'draft', total: '100.00' }),
  listItem({ id: 2, invoice_number: 'INV-0002', status: 'sent', total: '250.50', client_name: 'Beta LLC' }),
  listItem({ id: 3, invoice_number: 'INV-0003', status: 'paid', total: '1234.56' }),
]

export const dashboardStats: DashboardStats = {
  total_invoiced: '1485.06',
  total_paid: '1234.56',
  outstanding: '250.50',
  overdue_count: 1,
  overdue_amount: '80.00',
  client_count: 2,
  currency: 'USD',
}

export const revenue: RevenuePoint[] = Array.from({ length: 12 }, (_, i) => ({
  month: `2026-${String(i + 1).padStart(2, '0')}`,
  paid: i === 2 ? '1234.56' : '0.00',
}))

export const recent: RecentInvoice[] = invoiceRows.map((row) => ({
  id: row.id,
  invoice_number: row.invoice_number,
  client_name: row.client_name,
  issue_date: row.issue_date,
  due_date: row.due_date,
  status: row.status,
  total: row.total,
  currency: row.currency,
}))

export const statusBreakdown: StatusBreakdown[] = [
  { status: 'draft', count: 1, total: '100.00' },
  { status: 'sent', count: 1, total: '250.50' },
  { status: 'paid', count: 1, total: '1234.56' },
  { status: 'overdue', count: 1, total: '80.00' },
]

export const sampleInvoice: Invoice = {
  ...invoiceRows[0],
  items: [],
}

/** Default happy-path handlers; tests override them with `server.use(...)`. */
export const handlers = [
  http.post(apiUrl('/auth/login'), () => HttpResponse.json(tokens)),
  http.post(apiUrl('/auth/refresh'), () =>
    HttpResponse.json({ access_token: 'access-2', refresh_token: 'refresh-2', token_type: 'bearer' }),
  ),
  http.post(apiUrl('/auth/logout'), () => new HttpResponse(null, { status: 204 })),
  http.get(apiUrl('/auth/me'), () => HttpResponse.json(testUser)),

  http.get(apiUrl('/invoices'), ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const items = status ? invoiceRows.filter((row) => row.status === status) : invoiceRows
    const body: Page<InvoiceListItem> = { items, total: items.length, page: 1, page_size: 20 }
    return HttpResponse.json(body)
  }),

  http.get(apiUrl('/dashboard/stats'), () => HttpResponse.json(dashboardStats)),
  http.get(apiUrl('/dashboard/revenue'), () => HttpResponse.json(revenue)),
  http.get(apiUrl('/dashboard/recent'), () => HttpResponse.json(recent)),
  http.get(apiUrl('/dashboard/status-breakdown'), () => HttpResponse.json(statusBreakdown)),
]
