import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '../../lib/format'
import type { RevenuePoint } from '../../types'

export interface RevenueChartProps {
  data: RevenuePoint[]
  currency: string
  /** Chart height in pixels. */
  height?: number
}

interface ChartRow {
  month: string
  label: string
  fullLabel: string
  paid: number
}

const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short' })
const longMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

/** `2026-01` -> Date for the 1st of that month (local time, no timezone shift). */
function monthToDate(month: string): Date {
  const [year, mon] = month.split('-').map(Number)
  return new Date(year, (mon || 1) - 1, 1)
}

function toRows(data: RevenuePoint[]): ChartRow[] {
  return data.map((point) => {
    const date = monthToDate(point.month)
    const paid = Number.parseFloat(point.paid)
    return {
      month: point.month,
      label: shortMonth.format(date),
      fullLabel: longMonth.format(date),
      paid: Number.isFinite(paid) ? paid : 0,
    }
  })
}

function compactMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)
  } catch {
    return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
  }
}

/** Monthly paid revenue for the last 12 months as a single-series bar chart. */
export function RevenueChart({ data, currency, height = 280 }: RevenueChartProps) {
  const rows = toRows(data)
  const total = rows.reduce((sum, row) => sum + row.paid, 0)

  return (
    <figure className="w-full" aria-label="Paid revenue per month for the last 12 months">
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#64748b', fontSize: 12 }}
              interval={0}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={64}
              tick={{ fill: '#64748b', fontSize: 12 }}
              tickFormatter={(value: number) => compactMoney(value, currency)}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: 'rgb(148 163 184 / 0.15)' }}
              contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', fontSize: 13 }}
              labelFormatter={(_label, payload) => {
                const row = payload?.[0]?.payload as ChartRow | undefined
                return row?.fullLabel ?? ''
              }}
              formatter={(value) => [
                formatMoney(typeof value === 'number' || typeof value === 'string' ? value : 0, currency),
                'Paid',
              ]}
            />
            <Bar dataKey="paid" name="Paid" fill="var(--color-brand-600)" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {total === 0 && (
        <figcaption className="mt-2 text-center text-sm text-slate-500">
          No payments received in the last 12 months yet.
        </figcaption>
      )}
    </figure>
  )
}

export default RevenueChart
