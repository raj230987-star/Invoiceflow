import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { InvoiceForm } from '../../components/forms/InvoiceForm'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { GlassCard } from '../../components/ui/GlassCard'
import { Spinner } from '../../components/ui/Spinner'
import { useInvoice, useUpdateInvoice } from '../../hooks/useInvoices'
import { getErrorMessage } from '../../services/api'
import type { InvoiceCreatePayload } from '../../types'

/** Location state used to show a one-off message on the detail page. */
export interface InvoiceFlashState {
  message: string
}

export function InvoiceEditPage() {
  const { id } = useParams<{ id: string }>()
  const invoiceId = Number(id)
  const navigate = useNavigate()
  const { data: invoice, isLoading, isError, error } = useInvoice(invoiceId)
  const updateInvoice = useUpdateInvoice(invoiceId)

  const handleSubmit = (payload: InvoiceCreatePayload) => {
    updateInvoice.mutate(payload, {
      onSuccess: () =>
        navigate(`/invoices/${invoiceId}`, {
          replace: true,
          state: { message: 'Invoice saved' } satisfies InvoiceFlashState,
        }),
    })
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16 text-brand-600">
        <Spinner size="lg" label="Loading invoice" />
      </div>
    )
  }

  if (isError || !invoice) {
    return (
      <PageWrapper>
        <PageHeader title="Edit invoice" />
        <GlassCard hoverable={false}>
          <p className="text-red-600" role="alert">
            {getErrorMessage(error, 'Invoice not found')}
          </p>
        </GlassCard>
      </PageWrapper>
    )
  }

  if (invoice.status !== 'draft' && !updateInvoice.isPending) {
    return (
      <Navigate
        to={`/invoices/${invoice.id}`}
        replace
        state={{ message: 'Only draft invoices can be edited.' } satisfies InvoiceFlashState}
      />
    )
  }

  return (
    <PageWrapper>
      <PageHeader title={`Edit ${invoice.invoice_number}`} subtitle="Only draft invoices can be edited" />
      <InvoiceForm
        key={invoice.id}
        invoice={invoice}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/invoices/${invoice.id}`)}
        submitting={updateInvoice.isPending}
        submitError={updateInvoice.isError ? getErrorMessage(updateInvoice.error, 'Could not save invoice') : null}
      />
    </PageWrapper>
  )
}

export default InvoiceEditPage
