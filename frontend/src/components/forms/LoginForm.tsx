import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getErrorMessage } from '../../services/api'
import { AnimatedInput } from '../ui/AnimatedInput'
import { GradientButton } from '../ui/GradientButton'

interface LoginErrors {
  email?: string
  password?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(email: string, password: string): LoginErrors {
  const errors: LoginErrors = {}
  if (!email.trim()) errors.email = 'Email is required'
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address'
  if (!password) errors.password = 'Password is required'
  return errors
}

/** Path to return to after login: `state.from` set by ProtectedRoute, else `/dashboard`. */
function redirectPath(state: unknown): string {
  const from = (state as { from?: Partial<Location> } | null)?.from
  if (from?.pathname && from.pathname !== '/login' && from.pathname !== '/register') {
    return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
  }
  return '/dashboard'
}

export function LoginForm() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<LoginErrors>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validate(email, password)
    setErrors(validation)
    setApiError(null)
    if (Object.keys(validation).length > 0) return

    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate(redirectPath(location.state), { replace: true })
    } catch (error: unknown) {
      setApiError(getErrorMessage(error, 'Unable to sign in. Please try again.'))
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
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
        disabled={submitting}
        autoFocus
      />
      <AnimatedInput
        label="Password"
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="Your password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
        disabled={submitting}
      />
      <GradientButton type="submit" fullWidth loading={submitting}>
        {submitting ? 'Signing in…' : 'Sign in'}
      </GradientButton>
    </form>
  )
}

export default LoginForm
