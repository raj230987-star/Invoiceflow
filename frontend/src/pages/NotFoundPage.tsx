import { Link } from 'react-router-dom'
import { GlassCard } from '../components/ui/GlassCard'
import { MeshBackground } from '../components/layout/MeshBackground'
import { PageWrapper } from '../components/layout/PageWrapper'

export function NotFoundPage() {
  return (
    <PageWrapper className="flex min-h-screen items-center justify-center p-4">
      <MeshBackground />
      <GlassCard hoverable={false} className="w-full max-w-md text-center">
        <p className="text-6xl font-extrabold text-brand-600">404</p>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-slate-600">The page you are looking for does not exist or has moved.</p>
        <Link
          to="/dashboard"
          className="mt-6 inline-flex rounded-full bg-linear-to-r from-brand-600 to-accent-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-transform hover:-translate-y-0.5 active:scale-95"
        >
          Back to dashboard
        </Link>
      </GlassCard>
    </PageWrapper>
  )
}

export default NotFoundPage
