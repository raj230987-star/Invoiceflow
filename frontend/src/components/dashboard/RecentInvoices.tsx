import { Link } from 'react-router-dom'
import { formatDate, formatMoney } from '../../lib/format'
import type { RecentInvoice } from '../../services/dashboardService'
import { StatusBadge } from '../ui/StatusBadge'

export interface RecentInvoicesProps {
  invoices: RecentInvoice[]
}

/** The most recently created invoices; each row links to the invoice detail page. */
export function RecentInvoices({ invoices }: RecentInvoicesProps) {
  if (invoices.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
        <p className="text-sm font-medium text-slate-700">No invoices yet</p>
        <Link to="/invoices/new" className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline">
          Create your first invoice
        </Link>
      </div>
    )
  }

  return (
    <ul className="divide-y divide-slate-200" aria-label="Recent invoices">
      {invoices.map((invoice) => (
        <li key={invoice.id}>
          <Link
            to={`/invoices/${invoice.id}`}
            className="-mx-2 flex items-center gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-brand-50/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{invoice.invoice_number}</p>
              <p className="truncate text-xs text-slate-500">
                {invoice.client_name} · Due {formatDate(invoice.due_date)}
              </p>
            </div>
            <StatusBadge status={invoice.status} />
            <span className="w-28 shrink-0 text-right text-sm font-semibold text-slate-900 tabular-nums">
              {formatMoney(invoice.total, invoice.currency)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default RecentInvoices
