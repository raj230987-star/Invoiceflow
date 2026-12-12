import { formatDate, formatMoney } from '../../lib/format'
import type { Invoice, User } from '../../types'
import { GlassCard } from '../ui/GlassCard'
import { StatusBadge } from '../ui/StatusBadge'
import { TotalsPanel } from './TotalsPanel'

export interface InvoicePreviewProps {
  invoice: Invoice
  /** Invoice owner, for the business header (optional). */
  business?: Pick<User, 'full_name' | 'email' | 'business_name' | 'business_address' | 'tax_id'> | null
}

function formatQuantity(value: string): string {
  const n = Number.parseFloat(value)
  return Number.isFinite(n) ? String(n) : value
}

/** Read-only rendering of an invoice, laid out like the PDF. Uses server totals. */
export function InvoicePreview({ invoice, business }: InvoicePreviewProps) {
  const { client, currency } = invoice
  const items = [...invoice.items].sort((a, b) => a.position - b.position)
  return (
    <GlassCard hoverable={false} className="bg-white/90 p-6 sm:p-10">
      <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
        <div className="min-w-0 text-sm text-slate-600">
          {business && (
            <>
              <p className="text-lg font-bold text-slate-900">{business.business_name || business.full_name}</p>
              {business.business_address && <p className="whitespace-pre-line">{business.business_address}</p>}
              <p>{business.email}</p>
              {business.tax_id && <p>Tax ID: {business.tax_id}</p>}
            </>
          )}
        </div>
        <div className="text-left sm:text-right">
          <p className="bg-linear-to-r from-brand-600 to-accent-500 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">
            INVOICE
          </p>
          <p className="mt-1 font-semibold text-slate-900">{invoice.invoice_number}</p>
          <dl className="mt-2 space-y-0.5 text-sm text-slate-600">
            <div>
              <dt className="inline">Issue date: </dt>
              <dd className="inline">{formatDate(invoice.issue_date)}</dd>
            </div>
            <div>
              <dt className="inline">Due date: </dt>
              <dd className="inline">{formatDate(invoice.due_date)}</dd>
            </div>
          </dl>
          <StatusBadge status={invoice.status} className="mt-2" />
        </div>
      </div>

      {client && (
        <div className="mt-8 text-sm text-slate-600">
          <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Bill to</p>
          <p className="mt-1 font-semibold text-slate-900">{client.name}</p>
          {client.company && <p>{client.company}</p>}
          {client.address && <p className="whitespace-pre-line">{client.address}</p>}
          <p>{client.email}</p>
        </div>
      )}

      <div className="mt-8 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b-2 border-brand-500 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <th scope="col" className="py-2 pr-4">Description</th>
              <th scope="col" className="py-2 pr-4 text-right">Qty</th>
              <th scope="col" className="py-2 pr-4 text-right">Unit price</th>
              <th scope="col" className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="py-2 pr-4 whitespace-pre-line text-slate-900">{item.description}</td>
                <td className="py-2 pr-4 text-right text-slate-700">{formatQuantity(item.quantity)}</td>
                <td className="py-2 pr-4 text-right whitespace-nowrap text-slate-700">
                  {formatMoney(item.unit_price, currency)}
                </td>
                <td className="py-2 text-right font-medium whitespace-nowrap text-slate-900">
                  {formatMoney(item.amount, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex justify-end">
        <TotalsPanel
          subtotal={invoice.subtotal}
          taxRate={invoice.tax_rate}
          taxAmount={invoice.tax_amount}
          total={invoice.total}
          currency={currency}
        />
      </div>

      {invoice.notes && (
        <div className="mt-8 text-sm">
          <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Notes</p>
          <p className="mt-1 whitespace-pre-line text-slate-700">{invoice.notes}</p>
        </div>
      )}
    </GlassCard>
  )
}

export default InvoicePreview
