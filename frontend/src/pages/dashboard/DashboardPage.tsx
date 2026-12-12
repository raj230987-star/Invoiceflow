import { Link, useNavigate } from 'react-router-dom'
import { RevenueChart } from '../../components/charts/RevenueChart'
import { StatusChart } from '../../components/charts/StatusChart'
import { RecentInvoices } from '../../components/dashboard/RecentInvoices'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { EmptyState } from '../../components/ui/EmptyState'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Spinner } from '../../components/ui/Spinner'
import { StatCard } from '../../components/ui/StatCard'
import {
  useCurrentUser,
  useDashboardStats,
  useRecentInvoices,
  useRevenue,
  useStatusBreakdown,
} from '../../hooks/useDashboard'
import { formatMoney } from '../../lib/format'
import { getErrorMessage } from '../../services/api'

function greeting(now: Date = new Date()): string {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function firstName(fullName: string | undefined): string {
  return fullName?.trim().split(/\s+/)[0] ?? ''
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  )
}

const ICONS = {
  invoiced: 'M9 12h6m-6 4h6M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
  paid: 'M5 13l4 4L19 7',
  outstanding: 'M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  overdue: 'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
}

function StatSkeleton() {
  return (
    <div className="h-27 animate-pulse rounded-2xl border border-slate-200/80 bg-white/60 p-5" aria-hidden="true">
      <div className="h-3 w-24 rounded bg-slate-200" />
      <div className="mt-3 h-6 w-32 rounded bg-slate-200" />
    </div>
  )
}

function PanelLoading() {
  return (
    <div className="flex h-56 items-center justify-center text-brand-600">
      <Spinner size="lg" />
    </div>
  )
}

function PanelError({ error }: { error: unknown }) {
  return (
    <p role="alert" className="py-8 text-center text-sm text-red-600">
      {getErrorMessage(error, 'Could not load this section')}
    </p>
  )
}

export function DashboardPage() {
  const navigate = useNavigate()
  const me = useCurrentUser()
  const stats = useDashboardStats()
  const revenue = useRevenue()
  const breakdown = useStatusBreakdown()
  const recent = useRecentInvoices()

  const name = firstName(me.data?.full_name)
  const currency = stats.data?.currency ?? me.data?.default_currency ?? 'USD'
  const invoiceCount = breakdown.data?.reduce((sum, item) => sum + item.count, 0)
  const isNewUser = stats.data?.client_count === 0 && invoiceCount === 0

  const newInvoiceButton = (
    <GradientButton onClick={() => navigate('/invoices/new')}>+ New invoice</GradientButton>
  )

  return (
    <PageWrapper>
      <PageHeader
        title={name ? `${greeting()}, ${name}` : greeting()}
        subtitle="Invoiced, paid and outstanding at a glance"
        actions={!isNewUser ? newInvoiceButton : undefined}
      />

      {stats.isError && (
        <GlassCard hoverable={false} className="mb-6">
          <p role="alert" className="text-sm text-red-600">
            {getErrorMessage(stats.error, 'Could not load dashboard statistics')}
          </p>
          <GradientButton variant="secondary" className="mt-3" onClick={() => void stats.refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      )}

      {isNewUser ? (
        <EmptyState
          title="Welcome to InvoiceFlow"
          description="Add your first client, then create an invoice. Your revenue and invoice statuses will show up here."
          icon={<Icon path={ICONS.invoiced} />}
          action={
            <Link
              to="/clients/new"
              className="inline-flex items-center rounded-full bg-linear-to-r from-brand-600 to-accent-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/30"
            >
              Add your first client
            </Link>
          }
        />
      ) : (
        <>
          <section aria-label="Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.isPending ? (
              <>
                <StatSkeleton />
                <StatSkeleton />
                <StatSkeleton />
                <StatSkeleton />
              </>
            ) : stats.data ? (
              <>
                <StatCard
                  label="Total invoiced"
                  value={formatMoney(stats.data.total_invoiced, currency)}
                  hint="Sent, paid and overdue"
                  tone="brand"
                  icon={<Icon path={ICONS.invoiced} />}
                />
                <StatCard
                  label="Paid"
                  value={formatMoney(stats.data.total_paid, currency)}
                  tone="green"
                  icon={<Icon path={ICONS.paid} />}
                />
                <StatCard
                  label="Outstanding"
                  value={formatMoney(stats.data.outstanding, currency)}
                  hint="Sent and overdue"
                  tone="amber"
                  icon={<Icon path={ICONS.outstanding} />}
                />
                <StatCard
                  label="Overdue"
                  value={formatMoney(stats.data.overdue_amount, currency)}
                  hint={`${stats.data.overdue_count} invoice${stats.data.overdue_count === 1 ? '' : 's'} past due`}
                  tone="red"
                  icon={<Icon path={ICONS.overdue} />}
                />
              </>
            ) : null}
          </section>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <GlassCard hoverable={false} className="lg:col-span-2">
              <h2 className="text-base font-semibold text-slate-900">Revenue</h2>
              <p className="mb-4 text-xs text-slate-500">Paid invoices per month, last 12 months</p>
              {revenue.isPending ? (
                <PanelLoading />
              ) : revenue.isError ? (
                <PanelError error={revenue.error} />
              ) : (
                <RevenueChart data={revenue.data} currency={currency} />
              )}
            </GlassCard>

            <GlassCard hoverable={false}>
              <h2 className="text-base font-semibold text-slate-900">Invoices by status</h2>
              <p className="mb-4 text-xs text-slate-500">All invoices</p>
              {breakdown.isPending ? (
                <PanelLoading />
              ) : breakdown.isError ? (
                <PanelError error={breakdown.error} />
              ) : (
                <StatusChart data={breakdown.data} currency={currency} />
              )}
            </GlassCard>
          </div>

          <GlassCard hoverable={false} className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">Recent invoices</h2>
              <Link to="/invoices" className="text-sm font-semibold text-brand-700 hover:underline">
                View all
              </Link>
            </div>
            {recent.isPending ? (
              <PanelLoading />
            ) : recent.isError ? (
              <PanelError error={recent.error} />
            ) : (
              <RecentInvoices invoices={recent.data} />
            )}
          </GlassCard>
        </>
      )}
    </PageWrapper>
  )
}

export default DashboardPage
