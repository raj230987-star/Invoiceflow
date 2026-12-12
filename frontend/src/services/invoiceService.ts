import { AxiosError } from 'axios'
import { api } from './api'
import type {
  Invoice,
  InvoiceCreatePayload,
  InvoiceListParams,
  InvoiceStatus,
  InvoiceUpdatePayload,
  Page,
} from '../types'

/** Invoice row returned by `GET /invoices` (no items; client name flattened). */
export type InvoiceListItem = Omit<Invoice, 'items' | 'client'> & { client_name: string }

/** Strip empty / undefined params so they are not sent as `?status=`. */
function cleanParams(params: InvoiceListParams): InvoiceListParams {
  const out: InvoiceListParams = {}
  if (params.status) out.status = params.status
  if (params.client_id) out.client_id = params.client_id
  if (params.date_from) out.date_from = params.date_from
  if (params.date_to) out.date_to = params.date_to
  if (params.page) out.page = params.page
  if (params.page_size) out.page_size = params.page_size
  return out
}

export const invoiceService = {
  async list(params: InvoiceListParams = {}): Promise<Page<InvoiceListItem>> {
    const { data } = await api.get<Page<InvoiceListItem>>('/invoices', { params: cleanParams(params) })
    return data
  },

  async get(id: number): Promise<Invoice> {
    const { data } = await api.get<Invoice>(`/invoices/${id}`)
    return data
  },

  async create(payload: InvoiceCreatePayload): Promise<Invoice> {
    const { data } = await api.post<Invoice>('/invoices', payload)
    return data
  },

  async update(id: number, payload: InvoiceUpdatePayload): Promise<Invoice> {
    const { data } = await api.put<Invoice>(`/invoices/${id}`, payload)
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/invoices/${id}`)
  },

  async changeStatus(id: number, status: InvoiceStatus): Promise<Invoice> {
    const { data } = await api.patch<Invoice>(`/invoices/${id}/status`, { status })
    return data
  },

  async send(id: number): Promise<Invoice> {
    const { data } = await api.post<Invoice>(`/invoices/${id}/send`)
    return data
  },

  /** Download the invoice PDF (authenticated) and trigger a browser download. */
  async downloadPdf(id: number, invoiceNumber: string): Promise<void> {
    let data: Blob
    try {
      ;({ data } = await api.get<Blob>(`/invoices/${id}/pdf`, { responseType: 'blob' }))
    } catch (error: unknown) {
      // With responseType 'blob' the JSON error body arrives as a Blob; decode it so
      // getErrorMessage() can show the API's `detail` instead of a generic status text.
      if (error instanceof AxiosError && error.response?.data instanceof Blob) {
        try {
          error.response.data = JSON.parse(await error.response.data.text()) as unknown
        } catch {
          // Not JSON; keep the original error.
        }
      }
      throw error
    }
    const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = `${invoiceNumber}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
    } finally {
      // Give the browser a tick to start the download before revoking.
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  },
}

export default invoiceService
