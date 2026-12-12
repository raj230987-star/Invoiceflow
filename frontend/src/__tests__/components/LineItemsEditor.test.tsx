import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { LineItemsEditor, type LineItemDraft } from '../../components/invoices/LineItemsEditor'
import { TotalsPanel } from '../../components/invoices/TotalsPanel'
import { calculateInvoiceTotals } from '../../lib/invoiceMath'
import { formatMoney } from '../../lib/format'

let nextKey = 0
const row = (overrides: Partial<LineItemDraft> = {}): LineItemDraft => ({
  key: `row-${nextKey++}`,
  description: '',
  quantity: '1',
  unit_price: '',
  ...overrides,
})

function Harness({ initial, taxRate = '10' }: { initial: LineItemDraft[]; taxRate?: string }) {
  const [items, setItems] = useState(initial)
  const totals = calculateInvoiceTotals(items, taxRate)
  return (
    <>
      <LineItemsEditor
        items={items}
        currency="USD"
        onChange={setItems}
        onAdd={() => setItems((current) => [...current, row()])}
      />
      <TotalsPanel
        subtotal={totals.subtotal}
        taxRate={taxRate}
        taxAmount={totals.taxAmount}
        total={totals.total}
        currency="USD"
      />
    </>
  )
}

const usd = (value: string) => formatMoney(value, 'USD')

describe('LineItemsEditor', () => {
  it('adds rows and updates totals live', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[row({ description: 'Design', quantity: '2', unit_price: '50' })]} />)
    expect(screen.getByTestId('invoice-total')).toHaveTextContent(usd('110.00'))

    await user.click(screen.getByRole('button', { name: /add line item/i }))
    expect(screen.getByLabelText('Item 2 description')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Item 2 description'), 'Hosting')
    await user.type(screen.getByLabelText('Item 2 unit price'), '101.31')
    // subtotal 201.31, tax 10% = 20.131 -> 20.13
    expect(screen.getByTestId('invoice-total')).toHaveTextContent(usd('221.44'))
    expect(screen.getByText(usd('101.31'))).toBeInTheDocument()
  })

  it('removes rows but never the last one', async () => {
    const user = userEvent.setup()
    render(
      <Harness
        initial={[
          row({ description: 'A', quantity: '1', unit_price: '10' }),
          row({ description: 'B', quantity: '1', unit_price: '5' }),
        ]}
      />,
    )
    expect(screen.getByTestId('invoice-total')).toHaveTextContent(usd('16.50'))

    await user.click(screen.getByRole('button', { name: 'Remove item 1' }))
    // The removed row animates out (AnimatePresence) before it leaves the DOM.
    await waitFor(() => expect(screen.getAllByLabelText(/^Item \d+ description$/)).toHaveLength(1))
    expect(screen.queryByLabelText('Item 2 description')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Item 1 description')).toHaveValue('B')
    expect(screen.getByTestId('invoice-total')).toHaveTextContent(usd('5.50'))
    expect(screen.getByRole('button', { name: 'Remove item 1' })).toBeDisabled()
  })

  it('reorders rows', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[row({ description: 'First' }), row({ description: 'Second' })]} />)
    expect(screen.getByRole('button', { name: 'Move item 1 up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move item 2 down' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Move item 2 up' }))
    expect(screen.getByLabelText('Item 1 description')).toHaveValue('Second')
    expect(screen.getByLabelText('Item 2 description')).toHaveValue('First')
  })

  it('shows per-row errors and respects disabled', () => {
    render(
      <LineItemsEditor
        items={[row()]}
        currency="USD"
        onChange={vi.fn()}
        onAdd={vi.fn()}
        errors={[{ description: 'Description is required' }]}
        disabled
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Description is required')
    expect(screen.getByLabelText('Item 1 description')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Item 1 description')).toBeDisabled()
    expect(screen.getByRole('button', { name: /add line item/i })).toBeDisabled()
  })
})
