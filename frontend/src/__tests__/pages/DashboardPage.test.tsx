import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { formatMoney } from '../../lib/format'
import { DashboardPage } from '../../pages/dashboard/DashboardPage'
import { apiUrl, dashboardStats } from '../msw/handlers'
import { server } from '../msw/server'
import { renderWithProviders, seedTokens } from '../test-utils'

function renderPage() {
  seedTokens()
  return renderWithProviders(<DashboardPage />, { route: '/dashboard', path: '/dashboard' })
}

describe('DashboardPage', () => {
  it('renders the four stat cards from the API', async () => {
    renderPage()
    await screen.findByText('Total invoiced')
    const summary = within(screen.getByRole('region', { name: 'Summary' }))
    const card = (label: string) => summary.getByText(label).parentElement as HTMLElement
    expect(card('Total invoiced')).toHaveTextContent(formatMoney(dashboardStats.total_invoiced, 'USD'))
    expect(card('Paid')).toHaveTextContent(formatMoney(dashboardStats.total_paid, 'USD'))
    expect(card('Outstanding')).toHaveTextContent(formatMoney(dashboardStats.outstanding, 'USD'))
    expect(card('Overdue')).toHaveTextContent(formatMoney(dashboardStats.overdue_amount, 'USD'))
    expect(screen.getByText('1 invoice past due')).toBeInTheDocument()
  })

  it('greets the user by first name and lists recent invoices', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: /, Olivia$/ })).toBeInTheDocument()
    const recent = await screen.findByRole('list', { name: 'Recent invoices' })
    expect(recent).toHaveTextContent('INV-0001')
    expect(recent).toHaveTextContent('Beta LLC')
  })

  it('shows the welcome state for a brand-new user', async () => {
    server.use(
      http.get(apiUrl('/dashboard/stats'), () =>
        HttpResponse.json({ ...dashboardStats, total_invoiced: '0', total_paid: '0', outstanding: '0', overdue_count: 0, overdue_amount: '0', client_count: 0 }),
      ),
      http.get(apiUrl('/dashboard/status-breakdown'), () =>
        HttpResponse.json(['draft', 'sent', 'paid', 'overdue'].map((status) => ({ status, count: 0, total: '0' }))),
      ),
      http.get(apiUrl('/dashboard/recent'), () => HttpResponse.json([])),
    )
    renderPage()
    expect(await screen.findByText('Welcome to InvoiceFlow')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add your first client' })).toHaveAttribute('href', '/clients/new')
  })

  it('shows an error when stats fail to load', async () => {
    server.use(http.get(apiUrl('/dashboard/stats'), () => HttpResponse.json({ detail: 'Stats unavailable' }, { status: 500 })))
    renderPage()
    expect(await screen.findByText('Stats unavailable')).toBeInTheDocument()
  })
})
