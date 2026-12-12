/**
 * Format a monetary amount. The API returns decimals as strings, so both
 * strings and numbers are accepted.
 */
export function formatMoney(value: string | number, currency: string): string {
  const amount = typeof value === 'number' ? value : Number.parseFloat(value)
  const safe = Number.isFinite(amount) ? amount : 0
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(safe)
  } catch {
    // Unknown/invalid currency code: fall back to a plain number with the code.
    return `${new Intl.NumberFormat(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe)} ${currency}`
  }
}

/**
 * Format an ISO date (`2026-01-31`) or datetime string for display.
 * Date-only strings are treated as calendar dates (no timezone shift).
 */
export function formatDate(iso: string): string {
  if (!iso) return ''
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.exec(iso)
  const date = dateOnly
    ? (() => {
        const [y, m, d] = iso.split('-').map(Number)
        return new Date(y, m - 1, d)
      })()
    : new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}
