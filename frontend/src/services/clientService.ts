import { api } from './api'
import type { InvoiceListItem } from './invoiceService'
import type {
  Client,
  ClientCreatePayload,
  ClientDetail,
  ClientListParams,
  ClientUpdatePayload,
  Page,
} from '../types'

/** Typed wrappers around the `/clients` endpoints. */
export const clientService = {
  async list(params: ClientListParams = {}): Promise<Page<Client>> {
    const { data } = await api.get<Page<Client>>('/clients', {
      params: { ...params, search: params.search?.trim() || undefined },
    })
    return data
  },

  async get(id: number): Promise<ClientDetail> {
    const { data } = await api.get<ClientDetail>(`/clients/${id}`)
    return data
  },

  async create(payload: ClientCreatePayload): Promise<Client> {
    const { data } = await api.post<Client>('/clients', payload)
    return data
  },

  async update(id: number, payload: ClientUpdatePayload): Promise<Client> {
    const { data } = await api.put<Client>(`/clients/${id}`, payload)
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/clients/${id}`)
  },

  /** Invoices of one client (served by the invoices module). */
  async listInvoices(clientId: number, page = 1, pageSize = 100): Promise<Page<InvoiceListItem>> {
    const { data } = await api.get<Page<InvoiceListItem>>('/invoices', {
      params: { client_id: clientId, page, page_size: pageSize },
    })
    return data
  },
}

export default clientService
