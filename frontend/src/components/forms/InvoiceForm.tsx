import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { calculateInvoiceTotals } from '../../lib/invoiceMath'
import { api } from '../../services/api'
import type { Invoice, InvoiceCreatePayload, User } from '../../types'
import { ClientSelect } from '../invoices/ClientSelect'
import { LineItemsEditor, type LineItemDraft, type LineItemErrors } from '../invoices/LineItemsEditor'
import { TotalsPanel } from '../invoices/TotalsPanel'
import { AnimatedInput } from '../ui/AnimatedInput'
import { AnimatedTextarea } from '../ui/AnimatedTextarea'
import { GlassCard } from '../ui/GlassCard'
import { GradientButton } from '../ui/GradientButton'

export interface InvoiceFormProps {
  /** Existing invoice (edit mode). Omit to create. */
  invoice?: Invoice
  onSubmit: (payload: InvoiceCreatePayload) => void
  onCancel?: () => void
  submitting?: boolean
  submitError?: string | null
  submitLabel?: string
}

interface FormErrors {
  client?: string
  issueDate?: string
  dueDate?: string
  taxRate?: string
  items?: string
  lines: LineItemErrors[]
}

const FALLBACK_TERMS_DAYS = 14
const MONEY_RE = /^\d+(\.\d{1,2})?$/

let lineKeySeq = 0
function newLine(partial?: Partial<Omit<LineItemDraft, 'key'>>): LineItemDraft {
  lineKeySeq += 1
  return { key: `line-${lineKeySeq}`, description: '', quantity: '1', unit_price: '', ...partial }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function todayIso(): string {
  return toIsoDate(new Date())
}

function addDays(iso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return iso
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days)
  return toIsoDate(date)
}

async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>('/auth/me')
  return data
}

function validate(
  clientId: number | null,
  issueDate: string,
  dueDate: string,
  taxRate: string,
  items: LineItemDraft[],
): FormErrors {
  const errors: FormErrors = { lines: [] }
  if (!clientId) errors.client = 'Select a client'
  if (!issueDate) errors.issueDate = 'Issue date is required'
  if (dueDate && issueDate && dueDate < issueDate) errors.dueDate = 'Due date must be on or after the issue date'
  const rate = Number.parseFloat(taxRate)
  if (taxRate.trim() !== '' && (!MONEY_RE.test(taxRate.trim()) || rate < 0 || rate > 100)) {
    errors.taxRate = 'Tax rate must be between 0 and 100 (max 2 decimals)'
  }
  if (items.length === 0) errors.items = 'Add at least one line item'
  errors.lines = items.map((item) => {
    const line: LineItemErrors = {}
    if (!item.description.trim()) line.description = 'Required'
    const qty = item.quantity.trim()
    if (!MONEY_RE.test(qty) || Number.parseFloat(qty) <= 0) line.quantity = 'Must be > 0 (max 2 decimals)'
    const price = item.unit_price.trim()
    if (!MONEY_RE.test(price)) line.unit_price = 'Must be ≥ 0 (max 2 decimals)'
    return line
  })
  return errors
}

function hasErrors(errors: FormErrors): boolean {
  return Boolean(
    errors.client ||
      errors.issueDate ||
      errors.dueDate ||
      errors.taxRate ||
      errors.items ||
      errors.lines.some((line) => Object.keys(line).length > 0),
  )
}

/** Create / edit form for invoices with live (display-only) totals. */
export function InvoiceForm({
  invoice,
  onSubmit,
  onCancel,
  submitting = false,
  submitError,
  submitLabel,
}: InvoiceFormProps) {
  const [searchParams] = useSearchParams()
  const { data: me } = useQuery({ queryKey: ['invoice-form', 'me'], queryFn: fetchMe, retry: false })

  const [clientId, setClientId] = useState<number | null>(() => {
    if (invoice) return invoice.client_id
    const fromQuery = Number.parseInt(searchParams.get('client_id') ?? '', 10)
    return Number.isFinite(fromQuery) && fromQuery > 0 ? fromQuery : null
  })
  const [issueDate, setIssueDate] = useState<string>(() => invoice?.issue_date ?? todayIso())
  // null = follow the default (issue date + payment terms / user's tax rate)
  const [dueDateInput, setDueDateInput] = useState<string | null>(() => invoice?.due_date ?? null)
  const [taxRateInput, setTaxRateInput] = useState<string | null>(() =>
    invoice ? String(Number.parseFloat(invoice.tax_rate)) : null,
  )
  const [notes, setNotes] = useState<string>(() => invoice?.notes ?? '')
  const [items, setItems] = useState<LineItemDraft[]>(() =>
    invoice && invoice.items.length > 0
      ? [...invoice.items]
          .sort((a, b) => a.position - b.position)
          .map((item) =>
            newLine({ description: item.description, quantity: item.quantity, unit_price: item.unit_price }),
          )
      : [newLine()],
  )
  const [errors, setErrors] = useState<FormErrors | null>(null)

  const termsDays = me?.payment_terms_days ?? FALLBACK_TERMS_DAYS
  const dueDate = dueDateInput ?? (issueDate ? addDays(issueDate, termsDays) : '')
  const taxRate = taxRateInput ?? (me ? String(Number.parseFloat(me.default_tax_rate)) : '0')
  const currency = invoice?.currency ?? me?.default_currency ?? 'USD'
  const totals = calculateInvoiceTotals(items, taxRate)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validate(clientId, issueDate, dueDate, taxRate, items)
    if (hasErrors(found) || clientId === null) {
      setErrors(found)
      return
    }
    setErrors(null)
    onSubmit({
      client_id: clientId,
      issue_date: issueDate,
      // Untouched defaults are left to the server when the profile could not be loaded.
      due_date: dueDateInput ?? (me ? dueDate : null),
      tax_rate: taxRate.trim() === '' || (taxRateInput === null && !me) ? null : taxRate.trim(),
      notes: notes.trim() ? notes.trim() : null,
      items: items.map((item) => ({
        description: item.description.trim(),
        quantity: item.quantity.trim(),
        unit_price: item.unit_price.trim(),
      })),
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <GlassCard hoverable={false} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <ClientSelect value={clientId} onChange={setClientId} error={errors?.client} disabled={submitting} />
        </div>
        <AnimatedInput
          label="Issue date"
          type="date"
          value={issueDate}
          onChange={(event) => setIssueDate(event.target.value)}
          error={errors?.issueDate}
          disabled={submitting}
          required
        />
        <AnimatedInput
          label="Due date"
          type="date"
          value={dueDate}
          min={issueDate || undefined}
          onChange={(event) => setDueDateInput(event.target.value || null)}
          error={errors?.dueDate}
          disabled={submitting}
        />
        <AnimatedInput
          label="Tax rate (%)"
          type="number"
          inputMode="decimal"
          min="0"
          max="100"
          step="0.01"
          value={taxRate}
          onChange={(event) => setTaxRateInput(event.target.value)}
          error={errors?.taxRate}
          disabled={submitting}
        />
        <div className="flex items-end pb-2 text-sm text-slate-500">
          Currency: <span className="ml-1 font-semibold text-slate-700">{currency}</span>
        </div>
      </GlassCard>

      <GlassCard hoverable={false}>
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Line items</h2>
        <LineItemsEditor
          items={items}
          currency={currency}
          onChange={setItems}
          onAdd={() => setItems((current) => [...current, newLine()])}
          errors={errors?.lines}
          disabled={submitting}
        />
        {errors?.items && (
          <p className="mt-2 text-sm text-red-600" role="alert">
            {errors.items}
          </p>
        )}
        <div className="mt-6 flex justify-end border-t border-slate-200 pt-4">
          <TotalsPanel
            subtotal={totals.subtotal}
            taxRate={taxRate}
            taxAmount={totals.taxAmount}
            total={totals.total}
            currency={currency}
            hint="Totals are recalculated by the server when you save."
          />
        </div>
      </GlassCard>

      <GlassCard hoverable={false}>
        <AnimatedTextarea
          label="Notes"
          value={notes}
          maxLength={5000}
          placeholder="Payment instructions, thank-you note…"
          onChange={(event) => setNotes(event.target.value)}
          disabled={submitting}
        />
      </GlassCard>

      {submitError && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {submitError}
        </p>
      )}

      <div className="flex justify-end gap-3">
        {onCancel && (
          <GradientButton variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </GradientButton>
        )}
        <GradientButton type="submit" loading={submitting}>
          {submitLabel ?? (invoice ? 'Save changes' : 'Create invoice')}
        </GradientButton>
      </div>
    </form>
  )
}

export default InvoiceForm
