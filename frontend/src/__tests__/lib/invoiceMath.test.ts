import { describe, expect, it } from 'vitest'
import { calculateInvoiceTotals, centsToString, lineAmountCents, parseScaled } from '../../lib/invoiceMath'

describe('calculateInvoiceTotals (mirrors backend rule 2, ROUND_HALF_UP)', () => {
  it('19% tax on 201.31 is 38.25', () => {
    const totals = calculateInvoiceTotals([{ quantity: '1', unit_price: '201.31' }], '19')
    expect(totals).toEqual({ amounts: ['201.31'], subtotal: '201.31', taxAmount: '38.25', total: '239.56' })
  })

  it('rounds a half cent of tax up (0.50 at 1% = 0.01)', () => {
    const totals = calculateInvoiceTotals([{ quantity: 1, unit_price: 0.5 }], 1)
    expect(totals.taxAmount).toBe('0.01')
    expect(totals.total).toBe('0.51')
  })

  it('rounds line amounts half up', () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: '0.5', unit_price: '0.01' }, // 0.005 -> 0.01
        { quantity: '1.5', unit_price: '0.33' }, // 0.495 -> 0.50
      ],
      '0',
    )
    expect(totals.amounts).toEqual(['0.01', '0.50'])
    expect(totals.subtotal).toBe('0.51')
  })

  it('matches the backend multi-item case', () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: '2', unit_price: '50.00' },
        { quantity: '3', unit_price: '19.99' },
        { quantity: '0.25', unit_price: '100' },
      ],
      '7.5',
    )
    expect(totals).toEqual({
      amounts: ['100.00', '59.97', '25.00'],
      subtotal: '184.97',
      taxAmount: '13.87',
      total: '198.84',
    })
  })

  it('returns zeros for no lines and treats invalid rows as 0', () => {
    expect(calculateInvoiceTotals([], '19')).toEqual({
      amounts: [],
      subtotal: '0.00',
      taxAmount: '0.00',
      total: '0.00',
    })
    const totals = calculateInvoiceTotals(
      [
        { quantity: 'abc', unit_price: '10' },
        { quantity: '2', unit_price: '' },
        { quantity: '1', unit_price: '5' },
      ],
      'not-a-rate',
    )
    expect(totals.amounts).toEqual(['0.00', '0.00', '5.00'])
    expect(totals.taxAmount).toBe('0.00')
    expect(totals.total).toBe('5.00')
  })

  it('avoids floating point drift (0.1 + 0.2)', () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: 1, unit_price: 0.1 },
        { quantity: 1, unit_price: 0.2 },
      ],
      0,
    )
    expect(totals.subtotal).toBe('0.30')
  })

  it('100% tax doubles the subtotal', () => {
    expect(calculateInvoiceTotals([{ quantity: '1', unit_price: '10' }], '100').total).toBe('20.00')
  })
})

describe('parseScaled / centsToString / lineAmountCents', () => {
  it('parses decimals into scaled integers with half-up rounding', () => {
    expect(parseScaled('12.345')).toBe(1235n)
    expect(parseScaled('12.344')).toBe(1234n)
    expect(parseScaled('.5')).toBe(50n)
    expect(parseScaled('7')).toBe(700n)
    expect(parseScaled(' 3.10 ')).toBe(310n)
    expect(parseScaled(2.5)).toBe(250n)
  })

  it('rejects non-numeric input', () => {
    expect(parseScaled('')).toBeNull()
    expect(parseScaled('.')).toBeNull()
    expect(parseScaled('-1')).toBeNull()
    expect(parseScaled('1e3')).toBeNull()
    expect(parseScaled(Number.NaN)).toBeNull()
    expect(parseScaled(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('formats cents', () => {
    expect(centsToString(0n)).toBe('0.00')
    expect(centsToString(5n)).toBe('0.05')
    expect(centsToString(12345n)).toBe('123.45')
    expect(centsToString(-150n)).toBe('-1.50')
  })

  it('computes a line amount in cents', () => {
    expect(lineAmountCents({ quantity: '3', unit_price: '19.99' })).toBe(5997n)
    expect(lineAmountCents({ quantity: 'x', unit_price: '1' })).toBe(0n)
  })
})
