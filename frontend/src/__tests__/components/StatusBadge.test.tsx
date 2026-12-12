import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBadge } from '../../components/ui/StatusBadge'
import type { InvoiceStatus } from '../../types'

describe('StatusBadge', () => {
  const cases: [InvoiceStatus, string][] = [
    ['draft', 'Draft'],
    ['sent', 'Sent'],
    ['paid', 'Paid'],
    ['overdue', 'Overdue'],
  ]

  it.each(cases)('renders the %s status label', (status, label) => {
    render(<StatusBadge status={status} />)
    const badge = screen.getByText(label)
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('data-status', status)
  })

  it('uses distinct colors for paid and overdue', () => {
    render(
      <>
        <StatusBadge status="paid" />
        <StatusBadge status="overdue" />
      </>,
    )
    expect(screen.getByText('Paid').className).toContain('emerald')
    expect(screen.getByText('Overdue').className).toContain('red')
  })
})
