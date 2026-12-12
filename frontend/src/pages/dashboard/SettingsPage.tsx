import { AnimatePresence, motion } from 'framer-motion'
import { useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { AnimatedInput } from '../../components/ui/AnimatedInput'
import { AnimatedSelect, type SelectOption } from '../../components/ui/AnimatedSelect'
import { AnimatedTextarea } from '../../components/ui/AnimatedTextarea'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Spinner } from '../../components/ui/Spinner'
import { useAuth } from '../../context/AuthContext'
import { useCurrentUser, useUpdateSettings } from '../../hooks/useDashboard'
import { getErrorMessage } from '../../services/api'
import type { User, UserUpdatePayload } from '../../types'

const CURRENCIES: SelectOption[] = [
  { value: 'USD', label: 'USD - US Dollar' },
  { value: 'EUR', label: 'EUR - Euro' },
  { value: 'GBP', label: 'GBP - British Pound' },
  { value: 'INR', label: 'INR - Indian Rupee' },
  { value: 'AUD', label: 'AUD - Australian Dollar' },
  { value: 'CAD', label: 'CAD - Canadian Dollar' },
  { value: 'SGD', label: 'SGD - Singapore Dollar' },
  { value: 'AED', label: 'AED - UAE Dirham' },
  { value: 'JPY', label: 'JPY - Japanese Yen' },
  { value: 'CHF', label: 'CHF - Swiss Franc' },
  { value: 'NZD', label: 'NZD - New Zealand Dollar' },
  { value: 'ZAR', label: 'ZAR - South African Rand' },
]

interface SettingsForm {
  business_name: string
  business_address: string
  tax_id: string
  default_currency: string
  default_tax_rate: string
  payment_terms_days: string
}

type FormErrors = Partial<Record<keyof SettingsForm, string>>

type Feedback = { kind: 'success' | 'error'; message: string } | null

function toForm(user: User): SettingsForm {
  return {
    business_name: user.business_name ?? '',
    business_address: user.business_address ?? '',
    tax_id: user.tax_id ?? '',
    default_currency: user.default_currency,
    default_tax_rate: String(Number.parseFloat(user.default_tax_rate) || 0),
    payment_terms_days: String(user.payment_terms_days),
  }
}

function validate(form: SettingsForm): FormErrors {
  const errors: FormErrors = {}
  if (form.business_name.length > 255) errors.business_name = 'At most 255 characters'
  if (form.tax_id.length > 50) errors.tax_id = 'At most 50 characters'
  if (!/^[A-Z]{3}$/.test(form.default_currency)) errors.default_currency = 'Choose a currency'
  const tax = Number(form.default_tax_rate)
  if (form.default_tax_rate.trim() === '' || !Number.isFinite(tax) || tax < 0 || tax > 100) {
    errors.default_tax_rate = 'Enter a rate between 0 and 100'
  } else if (!/^\d+(\.\d{1,2})?$/.test(form.default_tax_rate.trim())) {
    errors.default_tax_rate = 'Use at most 2 decimal places'
  }
  const terms = Number(form.payment_terms_days)
  if (!/^\d+$/.test(form.payment_terms_days.trim()) || terms < 0 || terms > 365) {
    errors.payment_terms_days = 'Enter a whole number of days (0-365)'
  }
  return errors
}

function toPayload(form: SettingsForm): UserUpdatePayload {
  const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim())
  return {
    business_name: orNull(form.business_name),
    business_address: orNull(form.business_address),
    tax_id: orNull(form.tax_id),
    default_currency: form.default_currency,
    default_tax_rate: form.default_tax_rate.trim(),
    payment_terms_days: Number(form.payment_terms_days),
  }
}

function SettingsFormCard({ user }: { user: User }) {
  const update = useUpdateSettings()
  const { refreshUser } = useAuth()
  const [form, setForm] = useState<SettingsForm>(() => toForm(user))
  const [errors, setErrors] = useState<FormErrors>({})
  const [feedback, setFeedback] = useState<Feedback>(null)

  const setField = (field: keyof SettingsForm) => (value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => ({ ...prev, [field]: undefined }))
    setFeedback(null)
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validate(form)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    update.mutate(toPayload(form), {
      onSuccess: (user) => {
        setForm(toForm(user))
        setFeedback({ kind: 'success', message: 'Settings saved.' })
        // Keep the auth context (top bar, invoice defaults) in sync; failures here are non-fatal.
        refreshUser().catch(() => undefined)
      },
      onError: (error) => {
        setFeedback({ kind: 'error', message: getErrorMessage(error, 'Could not save settings') })
      },
    })
  }

  return (
    <GlassCard hoverable={false} className="max-w-3xl">
      <form onSubmit={onSubmit} noValidate className="space-y-8">
        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Business details</h2>
            <p className="text-xs text-slate-500">Shown on your invoices and PDFs.</p>
          </div>
          <AnimatedInput
            label="Business name"
            value={form.business_name}
            maxLength={255}
            onChange={(e) => setField('business_name')(e.target.value)}
            error={errors.business_name}
            autoComplete="organization"
          />
          <AnimatedTextarea
            label="Business address"
            rows={3}
            value={form.business_address}
            onChange={(e) => setField('business_address')(e.target.value)}
            error={errors.business_address}
          />
          <AnimatedInput
            label="Tax ID"
            value={form.tax_id}
            maxLength={50}
            onChange={(e) => setField('tax_id')(e.target.value)}
            error={errors.tax_id}
          />
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Invoice defaults</h2>
            <p className="text-xs text-slate-500">Applied to new invoices; existing invoices are unchanged.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <AnimatedSelect
              label="Default currency"
              value={form.default_currency}
              onChange={(e) => setField('default_currency')(e.target.value)}
              error={errors.default_currency}
              options={
                CURRENCIES.some((c) => c.value === form.default_currency)
                  ? CURRENCIES
                  : [{ value: form.default_currency, label: form.default_currency }, ...CURRENCIES]
              }
            />
            <AnimatedInput
              label="Default tax rate (%)"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              value={form.default_tax_rate}
              onChange={(e) => setField('default_tax_rate')(e.target.value)}
              error={errors.default_tax_rate}
            />
            <AnimatedInput
              label="Payment terms (days)"
              type="number"
              inputMode="numeric"
              min={0}
              max={365}
              step={1}
              value={form.payment_terms_days}
              onChange={(e) => setField('payment_terms_days')(e.target.value)}
              error={errors.payment_terms_days}
            />
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-4">
          <GradientButton type="submit" loading={update.isPending}>
            Save settings
          </GradientButton>
          <AnimatePresence>
            {feedback && (
              <motion.p
                key={feedback.kind}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                role={feedback.kind === 'error' ? 'alert' : 'status'}
                className={
                  feedback.kind === 'success'
                    ? 'text-sm font-medium text-emerald-700'
                    : 'text-sm font-medium text-red-600'
                }
              >
                {feedback.message}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </form>
    </GlassCard>
  )
}

export function SettingsPage() {
  const me = useCurrentUser()

  return (
    <PageWrapper>
      <PageHeader title="Settings" subtitle="Business details, currency, tax and payment terms" />

      {me.isPending ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading settings" />
        </div>
      ) : me.isError ? (
        <GlassCard hoverable={false}>
          <p role="alert" className="text-sm text-red-600">
            {getErrorMessage(me.error, 'Could not load your settings')}
          </p>
          <GradientButton variant="secondary" className="mt-3" onClick={() => void me.refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      ) : (
        <SettingsFormCard key={me.data.id} user={me.data} />
      )}
    </PageWrapper>
  )
}

export default SettingsPage
