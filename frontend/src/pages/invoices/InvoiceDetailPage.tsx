import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { InvoicePreview } from '../../components/invoices/InvoicePreview'
import { PageHeader } from '../../components/layout/PageHeader'
import { PageWrapper } from '../../components/layout/PageWrapper'
import { GlassCard } from '../../components/ui/GlassCard'
import { GradientButton } from '../../components/ui/GradientButton'
import { Modal } from '../../components/ui/Modal'
import { Spinner } from '../../components/ui/Spinner'
import {
  useChangeInvoiceStatus,
  useDeleteInvoice,
  useInvoice,
  useSendInvoice,
} from '../../hooks/useInvoices'
import { cn } from '../../lib/cn'
import { api, getErrorMessage } from '../../services/api'
import { invoiceService } from '../../services/invoiceService'
import type { User } from '../../types'
import type { InvoiceFlashState } from './InvoiceEditPage'

type ConfirmAction = 'send' | 'delete' | 'paid' | null

interface Feedback {
  tone: 'success' | 'error'
  text: string
}

async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>('/auth/me')
  return data
}

function readFlash(state: unknown): string | null {
  if (state && typeof state === 'object' && 'message' in state) {
    const { message } = state as InvoiceFlashState
    return typeof message === 'string' ? message : null
  }
  return null
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const invoiceId = Number(id)
  const navigate = useNavigate()
  const location = useLocation()
  const flash = readFlash(location.state)

  const { data: invoice, isLoading, isError, error } = useInvoice(invoiceId)
  const { data: me } = useQuery({ queryKey: ['invoice-form', 'me'], queryFn: fetchMe, retry: false })
  const sendInvoice = useSendInvoice(invoiceId)
  const changeStatus = useChangeInvoiceStatus(invoiceId)
  const deleteInvoice = useDeleteInvoice()

  const [confirm, setConfirm] = useState<ConfirmAction>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [downloading, setDownloading] = useState(false)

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
        <PageHeader title="Invoice" />
        <GlassCard hoverable={false}>
          <p className="text-red-600" role="alert">
            {getErrorMessage(error, 'Invoice not found')}
          </p>
          <GradientButton variant="secondary" className="mt-4" onClick={() => navigate('/invoices')}>
            Back to invoices
          </GradientButton>
        </GlassCard>
      </PageWrapper>
    )
  }

  const isDraft = invoice.status === 'draft'
  const canMarkPaid = invoice.status === 'sent' || invoice.status === 'overdue'
  const busy = sendInvoice.isPending || changeStatus.isPending || deleteInvoice.isPending

  const handleDownload = async () => {
    setDownloading(true)
    setFeedback(null)
    try {
      await invoiceService.downloadPdf(invoice.id, invoice.invoice_number)
    } catch (err: unknown) {
      setFeedback({ tone: 'error', text: getErrorMessage(err, 'Could not download the PDF') })
    } finally {
      setDownloading(false)
    }
  }

  const handleSend = () => {
    sendInvoice.mutate(undefined, {
      onSuccess: () => setFeedback({ tone: 'success', text: `Invoice emailed to ${invoice.client?.email ?? 'the client'}` }),
      onError: (err) => setFeedback({ tone: 'error', text: getErrorMessage(err, 'Could not send the invoice') }),
      onSettled: () => setConfirm(null),
    })
  }

  const handleMarkSent = () => {
    setFeedback(null)
    changeStatus.mutate('sent', {
      onSuccess: () => setFeedback({ tone: 'success', text: 'Invoice marked as sent' }),
      onError: (err) => setFeedback({ tone: 'error', text: getErrorMessage(err, 'Could not update the status') }),
    })
  }

  const handleMarkPaid = () => {
    changeStatus.mutate('paid', {
      onSuccess: () => setFeedback({ tone: 'success', text: 'Invoice marked as paid' }),
      onError: (err) => setFeedback({ tone: 'error', text: getErrorMessage(err, 'Could not update the status') }),
      onSettled: () => setConfirm(null),
    })
  }

  const handleDelete = () => {
    deleteInvoice.mutate(invoice.id, {
      onSuccess: () => navigate('/invoices', { replace: true }),
      onError: (err) => {
        setFeedback({ tone: 'error', text: getErrorMessage(err, 'Could not delete the invoice') })
        setConfirm(null)
      },
    })
  }

  const message = feedback ?? (flash ? { tone: 'success' as const, text: flash } : null)

  return (
    <PageWrapper>
      <PageHeader
        title={invoice.invoice_number}
        subtitle={invoice.client ? `Billed to ${invoice.client.name}` : undefined}
        actions={
          <>
            <GradientButton variant="secondary" onClick={() => void handleDownload()} loading={downloading}>
              Download PDF
            </GradientButton>
            <GradientButton onClick={() => setConfirm('send')} disabled={busy}>
              Send by email
            </GradientButton>
            {isDraft && (
              <GradientButton variant="secondary" onClick={handleMarkSent} loading={changeStatus.isPending} disabled={busy}>
                Mark as sent
              </GradientButton>
            )}
            {canMarkPaid && (
              <GradientButton onClick={() => setConfirm('paid')} disabled={busy}>
                Mark as paid
              </GradientButton>
            )}
            {isDraft && (
              <>
                <GradientButton
                  variant="secondary"
                  onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
                  disabled={busy}
                >
                  Edit
                </GradientButton>
                <GradientButton variant="danger" onClick={() => setConfirm('delete')} disabled={busy}>
                  Delete
                </GradientButton>
              </>
            )}
          </>
        }
      />

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'mb-4 rounded-xl border px-4 py-3 text-sm',
            message.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700',
          )}
        >
          {message.text}
        </p>
      )}

      <InvoicePreview invoice={invoice} business={me ?? null} />

      <Modal
        open={confirm === 'send'}
        title="Send invoice by email"
        onClose={() => setConfirm(null)}
        onConfirm={handleSend}
        confirmLabel="Send"
        loading={sendInvoice.isPending}
      >
        <p>
          {invoice.invoice_number} will be emailed as a PDF to{' '}
          <span className="font-semibold text-slate-900">{invoice.client?.email ?? 'the client'}</span>.
        </p>
        {isDraft && <p className="mt-2">The invoice will be marked as sent.</p>}
      </Modal>

      <Modal
        open={confirm === 'paid'}
        title="Mark invoice as paid"
        onClose={() => setConfirm(null)}
        onConfirm={handleMarkPaid}
        confirmLabel="Mark as paid"
        loading={changeStatus.isPending}
      >
        <p>Record {invoice.invoice_number} as paid today?</p>
      </Modal>

      <Modal
        open={confirm === 'delete'}
        title="Delete draft invoice"
        onClose={() => setConfirm(null)}
        onConfirm={handleDelete}
        confirmLabel="Delete"
        confirmVariant="danger"
        loading={deleteInvoice.isPending}
      >
        <p>{invoice.invoice_number} will be permanently deleted. This cannot be undone.</p>
      </Modal>
    </PageWrapper>
  )
}

export default InvoiceDetailPage
