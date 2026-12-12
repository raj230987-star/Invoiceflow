import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { GlassCard } from '../../components/ui/GlassCard'
import { Spinner } from '../../components/ui/Spinner'
import { StatCard } from '../../components/ui/StatCard'
import { useAdminStats } from '../../hooks/useAdmin'
import { getErrorMessage } from '../../services/api'

/** Amounts can mix currencies across users, so show a plain 2-decimal number. */
function formatAmount(value: string): string {
  const amount = Number.parseFloat(value)
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Number.isFinite(amount) ? amount : 0,
  )
}

const iconProps = {
  className: 'h-5 w-5',
  fill: 'none',
  viewBox: '0 0 24 24',
  stroke: 'currentColor',
  strokeWidth: 2,
  'aria-hidden': true,
} as const

const UsersIcon = () => (
  <svg {...iconProps}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-5-3.87M9 20H2v-2a4 4 0 015-3.87m6-4.13a4 4 0 11-8 0 4 4 0 018 0zm6 2a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
)
const ActiveIcon = () => (
  <svg {...iconProps}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
)
const InvoiceIcon = () => (
  <svg {...iconProps}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6M7 3h7l5 5v13a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z" />
  </svg>
)
const MoneyIcon = () => (
  <svg {...iconProps}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.66 0-3 .9-3 2s1.34 2 3 2 3 .9 3 2-1.34 2-3 2m0-8V6m0 10v2m9-6a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
)

export function AdminDashboardPage() {
  const { data: stats, isLoading, isError, error } = useAdminStats()

  return (
    <PageWrapper>
      <PageHeader
        title="Admin"
        subtitle="Platform overview"
        actions={
          <Link
            to="/admin/users"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-linear-to-r from-brand-600 to-accent-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/30 transition-shadow hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            Manage users
          </Link>
        }
      />

      {isLoading && (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading statistics" />
        </div>
      )}

      {isError && (
        <GlassCard hoverable={false}>
          <p role="alert" className="text-sm text-red-700">
            {getErrorMessage(error, 'Could not load statistics')}
          </p>
        </GlassCard>
      )}

      {stats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total users" value={stats.user_count} icon={<UsersIcon />} tone="brand" />
          <StatCard
            label="Active users"
            value={stats.active_users}
            icon={<ActiveIcon />}
            tone="green"
            hint={`${stats.user_count - stats.active_users} inactive`}
          />
          <StatCard label="Invoices" value={stats.invoice_count} icon={<InvoiceIcon />} tone="amber" />
          <StatCard
            label="Total invoiced"
            value={formatAmount(stats.total_invoiced)}
            icon={<MoneyIcon />}
            tone="slate"
            hint="Sent, paid and overdue; all currencies"
          />
        </div>
      )}
    </PageWrapper>
  )
}

export default AdminDashboardPage
