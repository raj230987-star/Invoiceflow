import { useState, type ChangeEvent, type FormEvent } from 'react'
import { getErrorMessage } from '../../services/api'
import type { Client, ClientCreatePayload } from '../../types'
import { AnimatedInput } from '../ui/AnimatedInput'
import { AnimatedTextarea } from '../ui/AnimatedTextarea'
import { GradientButton } from '../ui/GradientButton'

interface ClientFormValues {
  name: string
  email: string
  company: string
  phone: string
  address: string
  notes: string
}

type ClientFormErrors = Partial<Record<keyof ClientFormValues, string>>

export interface ClientFormProps {
  /** Existing client when editing; omit to create. */
  initialClient?: Client
  onSubmit: (payload: ClientCreatePayload) => Promise<unknown>
  onCancel?: () => void
  submitLabel?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const MAX_LENGTHS: Record<keyof ClientFormValues, number> = {
  name: 255,
  email: 255,
  company: 255,
  phone: 50,
  address: 2000,
  notes: 5000,
}

function toValues(client?: Client): ClientFormValues {
  return {
    name: client?.name ?? '',
    email: client?.email ?? '',
    company: client?.company ?? '',
    phone: client?.phone ?? '',
    address: client?.address ?? '',
    notes: client?.notes ?? '',
  }
}

function validate(values: ClientFormValues): ClientFormErrors {
  const errors: ClientFormErrors = {}
  if (!values.name.trim()) errors.name = 'Name is required'
  if (!values.email.trim()) errors.email = 'Email is required'
  else if (!EMAIL_RE.test(values.email.trim())) errors.email = 'Enter a valid email address'
  for (const key of Object.keys(MAX_LENGTHS) as (keyof ClientFormValues)[]) {
    if (!errors[key] && values[key].trim().length > MAX_LENGTHS[key]) {
      errors[key] = `Must be at most ${MAX_LENGTHS[key]} characters`
    }
  }
  return errors
}

function optional(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

/** Create / edit form for a client, with client-side validation and API error display. */
export function ClientForm({ initialClient, onSubmit, onCancel, submitLabel }: ClientFormProps) {
  const [values, setValues] = useState<ClientFormValues>(() => toValues(initialClient))
  const [errors, setErrors] = useState<ClientFormErrors>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleChange =
    (field: keyof ClientFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = event.target
      setValues((prev) => ({ ...prev, [field]: value }))
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }))
    }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors = validate(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setApiError(null)
    setSubmitting(true)
    try {
      await onSubmit({
        name: values.name.trim(),
        email: values.email.trim(),
        company: optional(values.company),
        phone: optional(values.phone),
        address: optional(values.address),
        notes: optional(values.notes),
      })
    } catch (error: unknown) {
      setApiError(getErrorMessage(error, 'Could not save the client'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {apiError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiError}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <AnimatedInput
          label="Name *"
          name="name"
          value={values.name}
          onChange={handleChange('name')}
          error={errors.name}
          autoComplete="name"
          maxLength={MAX_LENGTHS.name}
          required
        />
        <AnimatedInput
          label="Email *"
          name="email"
          type="email"
          value={values.email}
          onChange={handleChange('email')}
          error={errors.email}
          autoComplete="email"
          maxLength={MAX_LENGTHS.email}
          required
        />
        <AnimatedInput
          label="Company"
          name="company"
          value={values.company}
          onChange={handleChange('company')}
          error={errors.company}
          autoComplete="organization"
          maxLength={MAX_LENGTHS.company}
        />
        <AnimatedInput
          label="Phone"
          name="phone"
          type="tel"
          value={values.phone}
          onChange={handleChange('phone')}
          error={errors.phone}
          autoComplete="tel"
          maxLength={MAX_LENGTHS.phone}
        />
      </div>

      <AnimatedTextarea
        label="Address"
        name="address"
        rows={3}
        value={values.address}
        onChange={handleChange('address')}
        error={errors.address}
        maxLength={MAX_LENGTHS.address}
      />
      <AnimatedTextarea
        label="Notes"
        name="notes"
        rows={3}
        value={values.notes}
        onChange={handleChange('notes')}
        error={errors.notes}
        maxLength={MAX_LENGTHS.notes}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {onCancel && (
          <GradientButton variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </GradientButton>
        )}
        <GradientButton type="submit" loading={submitting}>
          {submitLabel ?? (initialClient ? 'Save changes' : 'Create client')}
        </GradientButton>
      </div>
    </form>
  )
}

export default ClientForm
