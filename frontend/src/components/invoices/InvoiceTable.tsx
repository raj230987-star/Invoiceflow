import { Link, useNavigate } from 'react-router-dom'
import { formatDate, formatMoney } from '../../lib/format'
import type { InvoiceStatus } from '../../types'
import { StatusBadge } from '../ui/StatusBadge'

/** Minimal invoice row; satisfied by `InvoiceListItem` and by `Invoice`. */
export interface InvoiceTableRow {
  id: number
  invoice_number: string
  issue_date: string
  due_date: string
  status: InvoiceStatus
  total: string
  currency: string
  client_name?: string
  client?: { name: string }
}

export interface InvoiceTableProps {
  invoices: InvoiceTableRow[]
  /** Show the client column (default true; hide it on a client's own page). */
  showClient?: boolean
}

/** Table of invoices; each row links to the invoice detail page. */
export function InvoiceTable({ invoices, showClient = true }: InvoiceTableProps) {
  const navigate = useNavigate()
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white/80 shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50/80 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">Number</th>
            {showClient && <th scope="col" className="px-4 py-3">Client</th>}
            <th scope="col" className="px-4 py-3">Issued</th>
            <th scope="col" className="px-4 py-3">Due</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {invoices.map((invoice) => (
            <tr
              key={invoice.id}
              onClick={() => navigate(`/invoices/${invoice.id}`)}
              className="cursor-pointer transition-colors hover:bg-brand-50/60"
            >
              <td className="px-4 py-3 font-semibold whitespace-nowrap text-slate-900">
                <Link
                  to={`/invoices/${invoice.id}`}
                  onClick={(event) => event.stopPropagation()}
                  className="hover:text-brand-700 focus:underline focus:outline-none"
                >
                  {invoice.invoice_number}
                </Link>
              </td>
              {showClient && (
                <td className="max-w-56 truncate px-4 py-3 text-slate-700">
                  {invoice.client_name ?? invoice.client?.name ?? ''}
                </td>
              )}
              <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(invoice.issue_date)}</td>
              <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(invoice.due_date)}</td>
              <td className="px-4 py-3">
                <StatusBadge status={invoice.status} />
              </td>
              <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900">
                {formatMoney(invoice.total, invoice.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default InvoiceTable
