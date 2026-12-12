import { Link, useLocation } from 'react-router-dom'
import { LoginForm } from '../../components/forms/LoginForm'
import { MeshBackground } from '../../components/layout/MeshBackground'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { GlassCard } from '../../components/ui/GlassCard'

export function LoginPage() {
  const location = useLocation()
  return (
    <PageWrapper className="flex min-h-screen flex-col items-center justify-center p-4">
      <MeshBackground />
      <div className="mb-6 flex items-center gap-2 text-2xl font-bold text-slate-900">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-brand-600 to-accent-500 text-base text-white">
          IF
        </span>
        InvoiceFlow
      </div>
      <GlassCard hoverable={false} className="w-full max-w-md p-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h1>
        <p className="mt-1 mb-6 text-sm text-slate-600">Sign in to manage your clients and invoices.</p>
        <LoginForm />
        <p className="mt-6 text-center text-sm text-slate-600">
          New to InvoiceFlow?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            Create an account
          </Link>
        </p>
      </GlassCard>
    </PageWrapper>
  )
}

export default LoginPage
