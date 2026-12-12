import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatMoney } from '../../lib/format'
import type { InvoiceStatus } from '../../types'

export interface StatusChartItem {
  status: InvoiceStatus
  count: number
  total: string
}

export interface StatusChartProps {
  data: StatusChartItem[]
  currency: string
  height?: number
}

/** Slice colors, matching StatusBadge: draft slate, sent blue, paid green, overdue red. */
const STATUS_COLORS: Record<InvoiceStatus, string> = {
  draft: '#94a3b8',
  sent: '#3b82f6',
  paid: '#10b981',
  overdue: '#ef4444',
}

const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  overdue: 'Overdue',
}

interface SliceRow {
  status: InvoiceStatus
  name: string
  count: number
  total: string
}

/** Donut chart of invoice counts per status, with a labelled legend. */
export function StatusChart({ data, currency, height = 220 }: StatusChartProps) {
  const totalCount = data.reduce((sum, item) => sum + item.count, 0)

  if (totalCount === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 text-center"
        style={{ height }}
      >
        <p className="text-sm font-medium text-slate-700">No invoices yet</p>
        <p className="mt-1 text-xs text-slate-500">Status breakdown appears once you create invoices.</p>
      </div>
    )
  }

  const slices: SliceRow[] = data
    .filter((item) => item.count > 0)
    .map((item) => ({ ...item, name: STATUS_LABELS[item.status] }))

  return (
    <div className="w-full">
      <div className="relative w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="count"
              nameKey="name"
              innerRadius="60%"
              outerRadius="90%"
              stroke="#ffffff"
              strokeWidth={2}
              isAnimationActive
            >
              {slices.map((slice) => (
                <Cell key={slice.status} fill={STATUS_COLORS[slice.status]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', fontSize: 13 }}
              formatter={(value, name, item) => {
                const row = item?.payload as SliceRow | undefined
                const count = typeof value === 'number' ? value : Number(value)
                const amount = row ? ` · ${formatMoney(row.total, currency)}` : ''
                return [`${count} invoice${count === 1 ? '' : 's'}${amount}`, name]
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-900">{totalCount}</span>
          <span className="text-xs text-slate-500">invoice{totalCount === 1 ? '' : 's'}</span>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2" aria-label="Invoices by status">
        {data.map((item) => (
          <li key={item.status} className="flex items-center gap-2 text-sm text-slate-700">
            <span
              className="h-3 w-3 shrink-0 rounded-sm"
              style={{ backgroundColor: STATUS_COLORS[item.status] }}
              aria-hidden="true"
            />
            <span className="truncate">{STATUS_LABELS[item.status]}</span>
            <span className="ml-auto font-semibold text-slate-900">{item.count}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default StatusChart
