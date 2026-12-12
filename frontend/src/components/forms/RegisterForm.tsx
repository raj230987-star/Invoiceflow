import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getErrorMessage } from '../../services/api'
import { AnimatedInput } from '../ui/AnimatedInput'
import { GradientButton } from '../ui/GradientButton'

interface RegisterValues {
  full_name: string
  email: string
  password: string
  confirmPassword: string
}

type RegisterErrors = Partial<Record<keyof RegisterValues, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_MIN = 8
const PASSWORD_MAX_BYTES = 72

function validate(values: RegisterValues): RegisterErrors {
  const errors: RegisterErrors = {}
  const name = values.full_name.trim()
  if (!name) errors.full_name = 'Full name is required'
  else if (name.length > 255) errors.full_name = 'Full name must be at most 255 characters'

  if (!values.email.trim()) errors.email = 'Email is required'
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Enter a valid email address'

  if (!values.password) errors.password = 'Password is required'
  else if (values.password.length < PASSWORD_MIN)
    errors.password = `Password must be at least ${PASSWORD_MIN} characters`
  else if (new TextEncoder().encode(values.password).length > PASSWORD_MAX_BYTES)
    errors.password = 'Password is too long (max 72 bytes)'

  if (!values.confirmPassword) errors.confirmPassword = 'Please confirm your password'
  else if (values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords do not match'
  return errors
}

const initialValues: RegisterValues = { full_name: '', email: '', password: '', confirmPassword: '' }

export function RegisterForm() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [values, setValues] = useState<RegisterValues>(initialValues)
  const [errors, setErrors] = useState<RegisterErrors>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const setField = (field: keyof RegisterValues) => (value: string) =>
    setValues((prev) => ({ ...prev, [field]: value }))

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validate(values)
    setErrors(validation)
    setApiError(null)
    if (Object.keys(validation).length > 0) return

    setSubmitting(true)
    try {
      await register({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
      })
      navigate('/dashboard', { replace: true })
    } catch (error: unknown) {
      setApiError(getErrorMessage(error, 'Unable to create your account. Please try again.'))
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {apiError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiError}
        </div>
      )}
      <AnimatedInput
        label="Full name"
        name="full_name"
        autoComplete="name"
        placeholder="Jane Doe"
        value={values.full_name}
        onChange={(event) => setField('full_name')(event.target.value)}
        error={errors.full_name}
        disabled={submitting}
        autoFocus
      />
      <AnimatedInput
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={values.email}
        onChange={(event) => setField('email')(event.target.value)}
        error={errors.email}
        disabled={submitting}
      />
      <AnimatedInput
        label="Password"
        type="password"
        name="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        value={values.password}
        onChange={(event) => setField('password')(event.target.value)}
        error={errors.password}
        disabled={submitting}
      />
      <AnimatedInput
        label="Confirm password"
        type="password"
        name="confirmPassword"
        autoComplete="new-password"
        placeholder="Repeat your password"
        value={values.confirmPassword}
        onChange={(event) => setField('confirmPassword')(event.target.value)}
        error={errors.confirmPassword}
        disabled={submitting}
      />
      <GradientButton type="submit" fullWidth loading={submitting}>
        {submitting ? 'Creating account…' : 'Create account'}
      </GradientButton>
    </form>
  )
}

export default RegisterForm
