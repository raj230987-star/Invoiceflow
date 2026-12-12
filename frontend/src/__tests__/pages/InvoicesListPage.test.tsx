import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { formatMoney } from '../../lib/format'
import { InvoicesListPage } from '../../pages/invoices/InvoicesListPage'
import { apiUrl, invoiceRows } from '../msw/handlers'
import { server } from '../msw/server'
import { renderWithProviders, seedTokens } from '../test-utils'

function renderPage(route = '/invoices') {
  seedTokens()
  return renderWithProviders(<InvoicesListPage />, { route, path: '/invoices' })
}

describe('InvoicesListPage', () => {
  it('renders invoice rows from the API', async () => {
    renderPage()
    expect(await screen.findByText('INV-0001')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(invoiceRows.length + 1)
    expect(within(table).getByText('Beta LLC')).toBeInTheDocument()
    expect(within(table).getByText(formatMoney('1234.56', 'USD'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'INV-0002' })).toHaveAttribute('href', '/invoices/2')
    expect(screen.getByText(/3 invoices/)).toBeInTheDocument()
  })

  it('updates the URL and refetches when a status tab is clicked', async () => {
    const requested: (string | null)[] = []
    server.use(
      http.get(apiUrl('/invoices'), ({ request }) => {
        const status = new URL(request.url).searchParams.get('status')
        requested.push(status)
        const items = status ? invoiceRows.filter((row) => row.status === status) : invoiceRows
        return HttpResponse.json({ items, total: items.length, page: 1, page_size: 20 })
      }),
    )
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('INV-0001')

    await user.click(screen.getByRole('tab', { name: 'Paid' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices?status=paid')
    expect(screen.getByRole('tab', { name: 'Paid' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText(/1 invoice ·/)).toBeInTheDocument()
    expect(screen.queryByText('INV-0001')).not.toBeInTheDocument()
    expect(screen.getByText('INV-0003')).toBeInTheDocument()
    expect(requested).toContain('paid')

    await user.click(screen.getByRole('tab', { name: 'All' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/invoices$/)
  })

  it('reads the status filter from the URL', async () => {
    renderPage('/invoices?status=sent')
    expect(await screen.findByText('INV-0002')).toBeInTheDocument()
    expect(screen.queryByText('INV-0001')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Sent' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows an empty state for a status without invoices', async () => {
    renderPage('/invoices?status=overdue')
    expect(await screen.findByText('No overdue invoices')).toBeInTheDocument()
  })

  it('shows an error with a retry button', async () => {
    server.use(http.get(apiUrl('/invoices'), () => HttpResponse.json({ detail: 'Database down' }, { status: 500 })))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Database down')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
