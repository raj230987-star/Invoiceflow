import { cn } from '../../lib/cn'
import { formatMoney } from '../../lib/format'

export interface TotalsPanelProps {
  subtotal: string
  taxRate: string
  taxAmount: string
  total: string
  currency: string
  /** Note shown under the totals (e.g. that the server recalculates them). */
  hint?: string
  className?: string
}

/** Subtotal / tax / total summary. */
export function TotalsPanel({ subtotal, taxRate, taxAmount, total, currency, hint, className }: TotalsPanelProps) {
  const rateNumber = Number.parseFloat(taxRate)
  const rateLabel = Number.isFinite(rateNumber) ? `${rateNumber}%` : '0%'
  return (
    <div className={cn('w-full max-w-sm space-y-2 text-sm', className)} aria-label="Invoice totals">
      <div className="flex justify-between text-slate-600">
        <span>Subtotal</span>
        <span className="font-medium text-slate-900">{formatMoney(subtotal, currency)}</span>
      </div>
      <div className="flex justify-between text-slate-600">
        <span>Tax ({rateLabel})</span>
        <span className="font-medium text-slate-900">{formatMoney(taxAmount, currency)}</span>
      </div>
      <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
        <span>Total</span>
        <span data-testid="invoice-total">{formatMoney(total, currency)}</span>
      </div>
      {hint && <p className="pt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

export default TotalsPanel
