import { AnimatePresence, motion } from 'framer-motion'
import { formatMoney } from '../../lib/format'
import { lineAmountCents, centsToString } from '../../lib/invoiceMath'
import { AnimatedInput } from '../ui/AnimatedInput'
import { GradientButton } from '../ui/GradientButton'

/** Editable line item; numbers are kept as strings to preserve user input. */
export interface LineItemDraft {
  /** Stable client-side key (not sent to the API). */
  key: string
  description: string
  quantity: string
  unit_price: string
}

/** Per-row validation messages, indexed like `items`. */
export type LineItemErrors = Partial<Record<'description' | 'quantity' | 'unit_price', string>>

export interface LineItemsEditorProps {
  items: LineItemDraft[]
  currency: string
  onChange: (items: LineItemDraft[]) => void
  onAdd: () => void
  errors?: LineItemErrors[]
  disabled?: boolean
}

const iconButton =
  'rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-brand-300 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40'

/** Rows of description / quantity / unit price with a live per-row amount. */
export function LineItemsEditor({ items, currency, onChange, onAdd, errors = [], disabled }: LineItemsEditorProps) {
  const update = (index: number, field: 'description' | 'quantity' | 'unit_price', value: string) => {
    onChange(items.map((item, i) => (i === index ? { ...item, [field]: value } : item)))
  }

  const remove = (index: number) => {
    onChange(items.filter((_, i) => i !== index))
  }

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChange(next)
  }

  return (
    <div className="space-y-3">
      <div className="hidden grid-cols-12 gap-3 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase md:grid">
        <span className="col-span-5">Description</span>
        <span className="col-span-2">Qty</span>
        <span className="col-span-2">Unit price</span>
        <span className="col-span-2 text-right">Amount</span>
        <span className="col-span-1" />
      </div>

      <AnimatePresence initial={false}>
        {items.map((item, index) => {
          const rowErrors = errors[index] ?? {}
          const amount = centsToString(lineAmountCents(item))
          return (
            <motion.div
              key={item.key}
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 24 }}
              className="grid grid-cols-12 items-start gap-3 rounded-xl border border-slate-200 bg-white/60 p-3 md:border-0 md:bg-transparent md:p-1"
            >
              <div className="col-span-12 md:col-span-5">
                <AnimatedInput
                  aria-label={`Item ${index + 1} description`}
                  placeholder="Description"
                  value={item.description}
                  maxLength={500}
                  onChange={(event) => update(index, 'description', event.target.value)}
                  error={rowErrors.description}
                  disabled={disabled}
                />
              </div>
              <div className="col-span-4 md:col-span-2">
                <AnimatedInput
                  aria-label={`Item ${index + 1} quantity`}
                  placeholder="Qty"
                  inputMode="decimal"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={item.quantity}
                  onChange={(event) => update(index, 'quantity', event.target.value)}
                  error={rowErrors.quantity}
                  disabled={disabled}
                />
              </div>
              <div className="col-span-4 md:col-span-2">
                <AnimatedInput
                  aria-label={`Item ${index + 1} unit price`}
                  placeholder="0.00"
                  inputMode="decimal"
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.unit_price}
                  onChange={(event) => update(index, 'unit_price', event.target.value)}
                  error={rowErrors.unit_price}
                  disabled={disabled}
                />
              </div>
              <div className="col-span-4 py-2.5 text-right font-medium text-slate-900 md:col-span-2">
                {formatMoney(amount, currency)}
              </div>
              <div className="col-span-12 flex justify-end gap-1 py-2 md:col-span-1 md:flex-col md:items-end md:py-0">
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={iconButton}
                    onClick={() => move(index, -1)}
                    disabled={disabled || index === 0}
                    aria-label={`Move item ${index + 1} up`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={iconButton}
                    onClick={() => move(index, 1)}
                    disabled={disabled || index === items.length - 1}
                    aria-label={`Move item ${index + 1} down`}
                  >
                    ↓
                  </button>
                </div>
                <button
                  type="button"
                  className={`${iconButton} hover:border-red-300 hover:text-red-600`}
                  onClick={() => remove(index)}
                  disabled={disabled || items.length <= 1}
                  aria-label={`Remove item ${index + 1}`}
                >
                  Remove
                </button>
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>

      <GradientButton variant="secondary" onClick={onAdd} disabled={disabled}>
        + Add line item
      </GradientButton>
    </div>
  )
}

export default LineItemsEditor
