import { describe, expect, it } from 'vitest'
import { formatDate, formatMoney } from '../../lib/format'

const usd = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(value)

describe('formatMoney', () => {
  it('formats decimal strings and numbers with the currency', () => {
    expect(formatMoney('1234.5', 'USD')).toBe(usd(1234.5))
    expect(formatMoney(99.99, 'USD')).toBe(usd(99.99))
    expect(formatMoney('0.00', 'EUR')).toBe(
      new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(0),
    )
  })

  it('treats non-numeric values as zero', () => {
    expect(formatMoney('abc', 'USD')).toBe(usd(0))
    expect(formatMoney(Number.NaN, 'USD')).toBe(usd(0))
  })

  it('falls back to a plain number with the code for an invalid currency', () => {
    const formatted = formatMoney('1234.5', 'US')
    expect(formatted.endsWith(' US')).toBe(true)
    expect(formatted).toContain(
      new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1234.5),
    )
  })
})

describe('formatDate', () => {
  const fmt = (date: Date) =>
    new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date)

  it('treats date-only strings as calendar dates (no timezone shift)', () => {
    expect(formatDate('2026-01-31')).toBe(fmt(new Date(2026, 0, 31)))
    expect(formatDate('2026-12-01')).toBe(fmt(new Date(2026, 11, 1)))
  })

  it('formats datetimes', () => {
    const iso = '2026-06-15T12:00:00Z'
    expect(formatDate(iso)).toBe(fmt(new Date(iso)))
  })

  it('returns empty or invalid input unchanged', () => {
    expect(formatDate('')).toBe('')
    expect(formatDate('not a date')).toBe('not a date')
  })
})
