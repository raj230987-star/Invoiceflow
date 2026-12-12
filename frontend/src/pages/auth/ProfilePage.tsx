import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { AnimatedInput } from '../../components/ui/AnimatedInput'
import { AnimatedTextarea } from '../../components/ui/AnimatedTextarea'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { useAuth } from '../../hooks/useAuth'
import { formatDate } from '../../lib/format'
import { getErrorMessage } from '../../services/api'
import type { User } from '../../types'

interface ProfileValues {
  full_name: string
  business_name: string
  business_address: string
  tax_id: string
}

type ProfileErrors = Partial<Record<keyof ProfileValues, string>>

function toValues(user: User): ProfileValues {
  return {
    full_name: user.full_name,
    business_name: user.business_name ?? '',
    business_address: user.business_address ?? '',
    tax_id: user.tax_id ?? '',
  }
}

function validate(values: ProfileValues): ProfileErrors {
  const errors: ProfileErrors = {}
  const name = values.full_name.trim()
  if (!name) errors.full_name = 'Full name is required'
  else if (name.length > 255) errors.full_name = 'Full name must be at most 255 characters'
  if (values.business_name.trim().length > 255) errors.business_name = 'Must be at most 255 characters'
  if (values.business_address.trim().length > 2000) errors.business_address = 'Must be at most 2000 characters'
  if (values.tax_id.trim().length > 50) errors.tax_id = 'Must be at most 50 characters'
  return errors
}

interface InfoRowProps {
  label: string
  value: string
}

function InfoRow({ label, value }: InfoRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="truncate text-sm font-medium text-slate-900">{value}</dd>
    </div>
  )
}

interface ProfileFormProps {
  user: User
}

function ProfileForm({ user }: ProfileFormProps) {
  const { updateProfile } = useAuth()
  const [values, setValues] = useState<ProfileValues>(() => toValues(user))
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [saving, setSaving] = useState(false)

  const setField = (field: keyof ProfileValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }))
    setSuccess(false)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validate(values)
    setErrors(validation)
    setApiError(null)
    setSuccess(false)
    if (Object.keys(validation).length > 0) return

    setSaving(true)
    try {
      const updated = await updateProfile({
        full_name: values.full_name.trim(),
        business_name: values.business_name.trim() || null,
        business_address: values.business_address.trim() || null,
        tax_id: values.tax_id.trim() || null,
      })
      setValues(toValues(updated))
      setSuccess(true)
    } catch (error: unknown) {
      setApiError(getErrorMessage(error, 'Unable to save your profile.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {apiError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiError}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          Profile saved.
        </div>
      )}
      <AnimatedInput
        label="Full name"
        name="full_name"
        autoComplete="name"
        value={values.full_name}
        onChange={(event) => setField('full_name', event.target.value)}
        error={errors.full_name}
        disabled={saving}
      />
      <AnimatedInput
        label="Business name"
        name="business_name"
        autoComplete="organization"
        placeholder="Optional"
        value={values.business_name}
        onChange={(event) => setField('business_name', event.target.value)}
        error={errors.business_name}
        disabled={saving}
      />
      <AnimatedTextarea
        label="Business address"
        name="business_address"
        placeholder="Shown on your invoices"
        rows={3}
        value={values.business_address}
        onChange={(event) => setField('business_address', event.target.value)}
        error={errors.business_address}
        disabled={saving}
      />
      <AnimatedInput
        label="Tax ID"
        name="tax_id"
        placeholder="Optional (e.g. VAT number)"
        value={values.tax_id}
        onChange={(event) => setField('tax_id', event.target.value)}
        error={errors.tax_id}
        disabled={saving}
      />
      <div className="flex justify-end">
        <GradientButton type="submit" loading={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </GradientButton>
      </div>
    </form>
  )
}

export function ProfilePage() {
  const { user } = useAuth()

  if (!user) return null

  return (
    <PageWrapper>
      <PageHeader title="Profile" subtitle="Your account and business details" />
      <div className="grid gap-6 lg:grid-cols-3">
        <GlassCard hoverable={false} className="lg:col-span-2">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Business details</h2>
          <ProfileForm key={user.id} user={user} />
        </GlassCard>

        <div className="space-y-6">
          <GlassCard hoverable={false}>
            <h2 className="mb-2 text-lg font-semibold text-slate-900">Account</h2>
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Email" value={user.email} />
              <InfoRow label="Role" value={user.is_admin ? 'Admin' : 'User'} />
              <InfoRow label="Status" value={user.is_active ? 'Active' : 'Inactive'} />
              <InfoRow label="Member since" value={formatDate(user.created_at)} />
            </dl>
          </GlassCard>

          <GlassCard hoverable={false}>
            <h2 className="mb-2 text-lg font-semibold text-slate-900">Invoice defaults</h2>
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Currency" value={user.default_currency} />
              <InfoRow label="Tax rate" value={`${user.default_tax_rate}%`} />
              <InfoRow label="Payment terms" value={`${user.payment_terms_days} days`} />
            </dl>
            <Link
              to="/settings"
              className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              Edit in Settings →
            </Link>
          </GlassCard>
        </div>
      </div>
    </PageWrapper>
  )
}

export default ProfilePage
