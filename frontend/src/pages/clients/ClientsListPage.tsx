import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClientCard } from '../../components/clients/ClientCard'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { AnimatedInput } from '../../components/ui/AnimatedInput'
import { AnimatedList } from '../../components/ui/AnimatedList'
import { EmptyState } from '../../components/ui/EmptyState'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Spinner } from '../../components/ui/Spinner'
import { useClients } from '../../hooks/useClients'
import { getErrorMessage } from '../../services/api'

const PAGE_SIZE = 12
const SEARCH_DEBOUNCE_MS = 300

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function ClientsListPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)

  const { data, isPending, isError, error, isFetching, refetch } = useClients({
    search: debouncedSearch || undefined,
    page,
    page_size: PAGE_SIZE,
  })

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const goToNew = () => navigate('/clients/new')

  return (
    <PageWrapper>
      <PageHeader
        title="Clients"
        subtitle="Manage the people and companies you bill"
        actions={<GradientButton onClick={goToNew}>Add client</GradientButton>}
      />

      <div className="mb-6 max-w-md">
        <AnimatedInput
          type="search"
          aria-label="Search clients"
          placeholder="Search by name, email or company"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
        />
      </div>

      {isPending ? (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading clients" />
        </div>
      ) : isError ? (
        <GlassCard hoverable={false} className="text-center">
          <p className="text-red-600">{getErrorMessage(error, 'Could not load clients')}</p>
          <GradientButton variant="secondary" className="mt-4" onClick={() => void refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      ) : data.items.length === 0 ? (
        debouncedSearch ? (
          <EmptyState
            title="No matching clients"
            description={`No clients match "${debouncedSearch}".`}
            action={
              <GradientButton variant="secondary" onClick={() => setSearch('')}>
                Clear search
              </GradientButton>
            }
          />
        ) : (
          <EmptyState
            title="No clients yet"
            description="Add your first client to start creating invoices."
            action={<GradientButton onClick={goToNew}>Add client</GradientButton>}
          />
        )
      ) : (
        <>
          <div className={isFetching ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
            <AnimatedList key={`${debouncedSearch}-${page}`}>
              {data.items.map((client) => (
                <ClientCard key={client.id} client={client} />
              ))}
            </AnimatedList>
          </div>

          {totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-3">
              <GradientButton
                variant="secondary"
                disabled={page <= 1 || isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </GradientButton>
              <p className="text-sm text-slate-600">
                Page {data.page} of {totalPages} · {data.total} clients
              </p>
              <GradientButton
                variant="secondary"
                disabled={page >= totalPages || isFetching}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </GradientButton>
            </nav>
          )}
        </>
      )}
    </PageWrapper>
  )
}

export default ClientsListPage
