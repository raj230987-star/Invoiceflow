import { useNavigate, useSearchParams } from 'react-router-dom'
import { InvoiceTable } from '../../components/invoices/InvoiceTable'
import { StatusTabs, type StatusFilter } from '../../components/invoices/StatusTabs'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { EmptyState } from '../../components/ui/EmptyState'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Spinner } from '../../components/ui/Spinner'
import { useInvoices } from '../../hooks/useInvoices'
import { getErrorMessage } from '../../services/api'
import { INVOICE_STATUSES, type InvoiceStatus } from '../../types'

const PAGE_SIZE = 20

function parseStatus(value: string | null): InvoiceStatus | undefined {
  return INVOICE_STATUSES.find((status) => status === value)
}

export function InvoicesListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const status = parseStatus(searchParams.get('status'))
  const parsedPage = Number.parseInt(searchParams.get('page') ?? '1', 10)
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const parsedClientId = Number.parseInt(searchParams.get('client_id') ?? '', 10)
  const clientId = Number.isFinite(parsedClientId) && parsedClientId > 0 ? parsedClientId : undefined

  const { data, isLoading, isError, error, isFetching, refetch } = useInvoices({
    status,
    client_id: clientId,
    page,
    page_size: PAGE_SIZE,
  })
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  const setStatus = (next: StatusFilter) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('status')
    else params.set('status', next)
    params.delete('page')
    setSearchParams(params)
  }

  const setPage = (next: number) => {
    const params = new URLSearchParams(searchParams)
    if (next <= 1) params.delete('page')
    else params.set('page', String(next))
    setSearchParams(params)
  }

  const clearClientFilter = () => {
    const params = new URLSearchParams(searchParams)
    params.delete('client_id')
    params.delete('page')
    setSearchParams(params)
  }

  const newInvoicePath = clientId ? `/invoices/new?client_id=${clientId}` : '/invoices/new'
  const newInvoiceButton = <GradientButton onClick={() => navigate(newInvoicePath)}>New invoice</GradientButton>

  return (
    <PageWrapper>
      <PageHeader title="Invoices" subtitle="Track every invoice from draft to paid" actions={newInvoiceButton} />

      {clientId && (
        <div className="mb-4 flex items-center gap-3 text-sm text-slate-600">
          <span>Showing invoices for one client.</span>
          <button type="button" className="font-medium text-brand-600 hover:underline" onClick={clearClientFilter}>
            Show all invoices
          </button>
        </div>
      )}

      <StatusTabs value={status ?? 'all'} onChange={setStatus} className="mb-6" />

      {isLoading ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading invoices" />
        </div>
      ) : isError ? (
        <GlassCard hoverable={false} className="text-center">
          <p className="text-red-600" role="alert">
            {getErrorMessage(error, 'Could not load invoices')}
          </p>
          <GradientButton variant="secondary" className="mt-4" onClick={() => void refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title={status ? `No ${status} invoices` : 'No invoices yet'}
          description={
            status
              ? 'Invoices with this status will show up here.'
              : 'Create your first invoice and send it to a client in minutes.'
          }
          action={newInvoiceButton}
        />
      ) : (
        <>
          <InvoiceTable invoices={data.items} />
          <nav className="mt-4 flex items-center justify-between text-sm text-slate-600" aria-label="Pagination">
            <span>
              {data.total} invoice{data.total === 1 ? '' : 's'} · page {page} of {totalPages}
              {isFetching && <Spinner size="sm" className="ml-2 text-brand-600" label="Refreshing" />}
            </span>
            <div className="flex gap-2">
              <GradientButton variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </GradientButton>
              <GradientButton variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </GradientButton>
            </div>
          </nav>
        </>
      )}
    </PageWrapper>
  )
}

export default InvoicesListPage
