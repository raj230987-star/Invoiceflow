import { motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { INVOICE_STATUSES, type InvoiceStatus } from '../../types'

export type StatusFilter = InvoiceStatus | 'all'

export interface StatusTabsProps {
  value: StatusFilter
  onChange: (value: StatusFilter) => void
  className?: string
}

const LABELS: Record<StatusFilter, string> = {
  all: 'All',
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  overdue: 'Overdue',
}

const TABS: StatusFilter[] = ['all', ...INVOICE_STATUSES]

/** Pill tabs to filter invoices by status. */
export function StatusTabs({ value, onChange, className }: StatusTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Filter invoices by status"
      className={cn('inline-flex flex-wrap gap-1 rounded-full border border-slate-200 bg-white/70 p-1', className)}
    >
      {TABS.map((tab) => {
        const active = tab === value
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab)}
            className={cn(
              'relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              active ? 'text-white' : 'text-slate-600 hover:text-brand-700',
            )}
          >
            {active && (
              <motion.span
                layoutId="invoice-status-tab"
                className="absolute inset-0 rounded-full bg-linear-to-r from-brand-600 to-accent-500 shadow-md shadow-brand-500/25"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative">{LABELS[tab]}</span>
          </button>
        )
      })}
    </div>
  )
}

export default StatusTabs
