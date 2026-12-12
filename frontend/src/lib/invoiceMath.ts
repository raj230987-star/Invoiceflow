/**
 * Display-only invoice totals. Mirrors backend business rule 2 using integer
 * arithmetic (BigInt cents) so there is no floating-point drift. The server's
 * values are always authoritative.
 *
 *   amount     = round(quantity × unit_price, 2)   (ROUND_HALF_UP)
 *   subtotal   = Σ amount
 *   tax_amount = round(subtotal × tax_rate / 100, 2) (ROUND_HALF_UP)
 *   total      = subtotal + tax_amount
 */

export interface LineInput {
  quantity: string | number
  unit_price: string | number
}

export interface InvoiceTotals {
  /** Per-line amounts as decimal strings (`"12.50"`); `"0.00"` for invalid rows. */
  amounts: string[]
  subtotal: string
  taxAmount: string
  total: string
}

const DECIMAL_RE = /^\s*(\d*)(?:\.(\d*))?\s*$/

/**
 * Parse a non-negative decimal into an integer scaled by 10^scale, rounding
 * half up beyond `scale` digits. Returns null when the input is not a number.
 */
export function parseScaled(value: string | number, scale = 2): bigint | null {
  const text = typeof value === 'number' ? (Number.isFinite(value) ? value.toString() : '') : value
  const match = DECIMAL_RE.exec(text)
  if (!match) return null
  const intPart = match[1] ?? ''
  const fracPart = match[2] ?? ''
  if (intPart === '' && fracPart === '') return null
  const padded = (fracPart + '0'.repeat(scale + 1)).slice(0, scale + 1)
  const raw = BigInt((intPart || '0') + padded) // scaled by 10^(scale+1)
  return (raw + 5n) / 10n
}

/** Integer division rounding half up (non-negative operands). */
function divHalfUp(numerator: bigint, divisor: bigint): bigint {
  return (numerator * 2n + divisor) / (divisor * 2n)
}

/** Format integer cents as a decimal string, e.g. `12345n` → `"123.45"`. */
export function centsToString(cents: bigint): string {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  const whole = abs / 100n
  const frac = (abs % 100n).toString().padStart(2, '0')
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`
}

/** Amount (in cents) of a single line, or 0 when inputs are invalid. */
export function lineAmountCents(line: LineInput): bigint {
  const qty = parseScaled(line.quantity) // hundredths
  const price = parseScaled(line.unit_price) // cents
  if (qty === null || price === null) return 0n
  return divHalfUp(qty * price, 100n)
}

/** Compute display totals for a set of lines and a tax rate (percent). */
export function calculateInvoiceTotals(lines: LineInput[], taxRate: string | number): InvoiceTotals {
  const amountCents = lines.map(lineAmountCents)
  const subtotal = amountCents.reduce((sum, value) => sum + value, 0n)
  const rate = parseScaled(taxRate) ?? 0n // hundredths of a percent
  const tax = divHalfUp(subtotal * rate, 10000n)
  return {
    amounts: amountCents.map(centsToString),
    subtotal: centsToString(subtotal),
    taxAmount: centsToString(tax),
    total: centsToString(subtotal + tax),
  }
}
