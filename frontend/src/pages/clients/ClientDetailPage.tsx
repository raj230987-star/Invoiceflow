import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { EmptyState } from '../../components/ui/EmptyState'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Modal } from '../../components/ui/Modal'
import { Spinner } from '../../components/ui/Spinner'
import { StatCard } from '../../components/ui/StatCard'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../hooks/useAuth'
import { useClient, useClientInvoices, useDeleteClient } from '../../hooks/useClients'
import { formatDate, formatMoney } from '../../lib/format'
import { getErrorMessage } from '../../services/api'

const DEFAULT_CURRENCY = 'USD'

function ContactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm whitespace-pre-line text-slate-800">{children}</dd>
    </div>
  )
}

export function ClientDetailPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { id } = useParams<{ id: string }>()
  const clientId = Number(id)
  const validId = Number.isInteger(clientId) && clientId > 0

  const { data: client, isPending, isError, error } = useClient(clientId)
  const invoicesQuery = useClientInvoices(clientId)
  const deleteClient = useDeleteClient()

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const invoices = invoicesQuery.data?.items ?? []
  const currency = invoices[0]?.currency ?? user?.default_currency ?? DEFAULT_CURRENCY

  const openConfirm = () => {
    setDeleteError(null)
    setConfirmOpen(true)
  }

  const closeConfirm = () => {
    if (!deleteClient.isPending) setConfirmOpen(false)
  }

  const handleDelete = () => {
    setDeleteError(null)
    deleteClient.mutate(clientId, {
      onSuccess: () => {
        setConfirmOpen(false)
        navigate('/clients', { replace: true })
      },
      onError: (err: unknown) => {
        setDeleteError(getErrorMessage(err, 'Could not delete the client'))
      },
    })
  }

  if (!validId || isError) {
    return (
      <PageWrapper>
        <PageHeader title="Client" />
        <GlassCard hoverable={false}>
          <p className="text-red-600">{getErrorMessage(error, 'Client not found')}</p>
          <Link to="/clients" className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline">
            Back to clients
          </Link>
        </GlassCard>
      </PageWrapper>
    )
  }

  if (isPending) {
    return (
      <PageWrapper>
        <div className="flex justify-center py-16 text-brand-600">
          <Spinner size="lg" label="Loading client" />
        </div>
      </PageWrapper>
    )
  }

  const summary = client.invoice_summary

  return (
    <PageWrapper>
      <PageHeader
        title={client.name}
        subtitle={client.company ?? client.email}
        actions={
          <>
            <GradientButton onClick={() => navigate(`/invoices/new?client_id=${client.id}`)}>New invoice</GradientButton>
            <GradientButton variant="secondary" onClick={() => navigate(`/clients/${client.id}/edit`)}>
              Edit
            </GradientButton>
            <GradientButton variant="danger" onClick={openConfirm}>
              Delete
            </GradientButton>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Invoices" value={summary.invoice_count} tone="slate" />
        <StatCard
          label="Total invoiced"
          value={formatMoney(summary.total_invoiced, currency)}
          hint="Sent, paid and overdue"
          tone="brand"
        />
        <StatCard
          label="Outstanding"
          value={formatMoney(summary.outstanding, currency)}
          hint="Sent and overdue"
          tone={Number.parseFloat(summary.outstanding) > 0 ? 'amber' : 'green'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <GlassCard hoverable={false} className="lg:col-span-1">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Contact</h2>
          <dl className="space-y-4">
            <ContactRow label="Email">
              <a href={`mailto:${client.email}`} className="text-brand-600 hover:underline">
                {client.email}
              </a>
            </ContactRow>
            {client.company && <ContactRow label="Company">{client.company}</ContactRow>}
            {client.phone && <ContactRow label="Phone">{client.phone}</ContactRow>}
            {client.address && <ContactRow label="Address">{client.address}</ContactRow>}
            {client.notes && <ContactRow label="Notes">{client.notes}</ContactRow>}
            <ContactRow label="Client since">{formatDate(client.created_at)}</ContactRow>
          </dl>
        </GlassCard>

        <div className="lg:col-span-2">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Invoices</h2>
          {invoicesQuery.isPending ? (
            <div className="flex justify-center py-10 text-brand-600">
              <Spinner label="Loading invoices" />
            </div>
          ) : invoicesQuery.isError ? (
            <GlassCard hoverable={false}>
              <p className="text-red-600">{getErrorMessage(invoicesQuery.error, 'Could not load invoices')}</p>
            </GlassCard>
          ) : invoices.length === 0 ? (
            <EmptyState
              title="No invoices yet"
              description={`Create the first invoice for ${client.name}.`}
              action={
                <GradientButton onClick={() => navigate(`/invoices/new?client_id=${client.id}`)}>
                  New invoice
                </GradientButton>
              }
            />
          ) : (
            <GlassCard hoverable={false} className="overflow-x-auto p-0">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Number
                    </th>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Issued
                    </th>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Due
                    </th>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-semibold">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-5 py-3 font-medium">
                        <Link to={`/invoices/${invoice.id}`} className="text-brand-600 hover:underline">
                          {invoice.invoice_number}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-slate-700">{formatDate(invoice.issue_date)}</td>
                      <td className="px-5 py-3 text-slate-700">{formatDate(invoice.due_date)}</td>
                      <td className="px-5 py-3">
                        <StatusBadge status={invoice.status} />
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-900">
                        {formatMoney(invoice.total, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {invoicesQuery.data && invoicesQuery.data.total > invoices.length && (
                <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
                  Showing {invoices.length} of {invoicesQuery.data.total} invoices.{' '}
                  <Link to={`/invoices?client_id=${client.id}`} className="text-brand-600 hover:underline">
                    View all
                  </Link>
                </p>
              )}
            </GlassCard>
          )}
        </div>
      </div>

      <Modal
        open={confirmOpen}
        title="Delete client?"
        onClose={closeConfirm}
        onConfirm={handleDelete}
        confirmLabel="Delete"
        confirmVariant="danger"
        loading={deleteClient.isPending}
      >
        <p>
          This permanently deletes <strong className="text-slate-900">{client.name}</strong> and any of their draft
          invoices. Clients with sent, paid or overdue invoices cannot be deleted.
        </p>
        {deleteError && (
          <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
            {deleteError}
          </p>
        )}
      </Modal>
    </PageWrapper>
  )
}

export default ClientDetailPage
