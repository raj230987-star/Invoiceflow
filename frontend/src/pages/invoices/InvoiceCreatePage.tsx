import { useNavigate } from 'react-router-dom'
import { InvoiceForm } from '../../components/forms/InvoiceForm'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { useCreateInvoice } from '../../hooks/useInvoices'
import { getErrorMessage } from '../../services/api'
import type { InvoiceCreatePayload } from '../../types'

export function InvoiceCreatePage() {
  const navigate = useNavigate()
  const createInvoice = useCreateInvoice()

  const handleSubmit = (payload: InvoiceCreatePayload) => {
    createInvoice.mutate(payload, {
      onSuccess: (invoice) => navigate(`/invoices/${invoice.id}`, { replace: true }),
    })
  }

  return (
    <PageWrapper>
      <PageHeader title="New invoice" subtitle="Add line items and tax; totals are calculated for you" />
      <InvoiceForm
        onSubmit={handleSubmit}
        onCancel={() => navigate(-1)}
        submitting={createInvoice.isPending}
        submitError={createInvoice.isError ? getErrorMessage(createInvoice.error, 'Could not create invoice') : null}
      />
    </PageWrapper>
  )
}

export default InvoiceCreatePage
