import { useEffect, useState } from 'react'
import { UsersTable } from '../../components/admin/UsersTable'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { AnimatedInput } from '../../components/ui/AnimatedInput'
import { EmptyState } from '../../components/ui/EmptyState'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Spinner } from '../../components/ui/Spinner'
import { useAdminUsers } from '../../hooks/useAdmin'
import { getErrorMessage } from '../../services/api'

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300

export function AdminUsersPage() {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const handle = window.setTimeout(() => {
      // Runs only when the input changed, so a new search always starts at page 1.
      setSearch(searchInput.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [searchInput])

  const { data, isLoading, isError, error, isFetching } = useAdminUsers({
    search: search || undefined,
    page,
    page_size: PAGE_SIZE,
  })

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  return (
    <PageWrapper>
      <PageHeader title="Users" subtitle="Activate or deactivate accounts" />

      <div className="mb-4 flex items-center gap-3">
        <div className="w-full max-w-md">
          <AnimatedInput
            type="search"
            placeholder="Search by email, name or business"
            aria-label="Search users"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        {isFetching && !isLoading && <Spinner size="sm" className="text-brand-600" label="Updating" />}
      </div>

      {isLoading && (
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading users" />
        </div>
      )}

      {isError && (
        <GlassCard hoverable={false}>
          <p role="alert" className="text-sm text-red-700">
            {getErrorMessage(error, 'Could not load users')}
          </p>
        </GlassCard>
      )}

      {data && data.items.length === 0 && (
        <EmptyState
          title="No users found"
          description={search ? `No users match "${search}".` : 'There are no users yet.'}
        />
      )}

      {data && data.items.length > 0 && (
        <>
          <UsersTable users={data.items} />
          <div className="mt-4 flex flex-col items-center justify-between gap-3 text-sm text-slate-600 sm:flex-row">
            <span>
              {data.total} user{data.total === 1 ? '' : 's'} · Page {data.page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <GradientButton
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </GradientButton>
              <GradientButton
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </GradientButton>
            </div>
          </div>
        </>
      )}
    </PageWrapper>
  )
}

export default AdminUsersPage
