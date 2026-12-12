import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TotalsPanel } from '../../components/invoices/TotalsPanel'
import { formatMoney } from '../../lib/format'

describe('TotalsPanel', () => {
  it('shows subtotal, tax with rate and total', () => {
    render(
      <TotalsPanel subtotal="201.31" taxRate="19.00" taxAmount="38.25" total="239.56" currency="EUR" hint="Server recalculates" />,
    )
    const panel = screen.getByLabelText('Invoice totals')
    expect(within(panel).getByText(formatMoney('201.31', 'EUR'))).toBeInTheDocument()
    expect(within(panel).getByText('Tax (19%)')).toBeInTheDocument()
    expect(within(panel).getByText(formatMoney('38.25', 'EUR'))).toBeInTheDocument()
    expect(screen.getByTestId('invoice-total')).toHaveTextContent(formatMoney('239.56', 'EUR'))
    expect(screen.getByText('Server recalculates')).toBeInTheDocument()
  })

  it('falls back to 0% for an invalid rate and hides the hint', () => {
    render(<TotalsPanel subtotal="10" taxRate="" taxAmount="0" total="10" currency="USD" />)
    expect(screen.getByText('Tax (0%)')).toBeInTheDocument()
    expect(screen.queryByText(/recalculates/)).not.toBeInTheDocument()
  })

  it('shows fractional rates', () => {
    render(<TotalsPanel subtotal="10" taxRate="7.5" taxAmount="0.75" total="10.75" currency="USD" />)
    expect(screen.getByText('Tax (7.5%)')).toBeInTheDocument()
  })
})
