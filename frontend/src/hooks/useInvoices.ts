import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { invoiceService } from '../services/invoiceService'
import type { Invoice, InvoiceCreatePayload, InvoiceListParams, InvoiceStatus, InvoiceUpdatePayload } from '../types'

export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (params: InvoiceListParams) => ['invoices', params] as const,
  detail: (id: number) => ['invoice', id] as const,
}

/** Invalidate every cache that shows invoice-derived data. */
function invalidateInvoiceData(queryClient: QueryClient, id?: number): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
    id !== undefined ? queryClient.invalidateQueries({ queryKey: invoiceKeys.detail(id) }) : Promise.resolve(),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['clients'] }),
    queryClient.invalidateQueries({ queryKey: ['client'] }),
  ])
}

export function useInvoices(params: InvoiceListParams = {}) {
  return useQuery({
    queryKey: invoiceKeys.list(params),
    queryFn: () => invoiceService.list(params),
    placeholderData: keepPreviousData,
  })
}

export function useInvoice(id: number | undefined) {
  return useQuery({
    queryKey: invoiceKeys.detail(id ?? 0),
    queryFn: () => invoiceService.get(id as number),
    enabled: id !== undefined && Number.isFinite(id) && id > 0,
  })
}

export function useCreateInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: InvoiceCreatePayload) => invoiceService.create(payload),
    onSuccess: async (invoice: Invoice) => {
      queryClient.setQueryData(invoiceKeys.detail(invoice.id), invoice)
      await invalidateInvoiceData(queryClient)
    },
  })
}

export function useUpdateInvoice(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: InvoiceUpdatePayload) => invoiceService.update(id, payload),
    onSuccess: async (invoice: Invoice) => {
      queryClient.setQueryData(invoiceKeys.detail(id), invoice)
      await invalidateInvoiceData(queryClient)
    },
  })
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => invoiceService.remove(id),
    onSuccess: async (_data: void, id: number) => {
      queryClient.removeQueries({ queryKey: invoiceKeys.detail(id) })
      await invalidateInvoiceData(queryClient)
    },
  })
}

export function useChangeInvoiceStatus(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (status: InvoiceStatus) => invoiceService.changeStatus(id, status),
    onSuccess: async (invoice: Invoice) => {
      queryClient.setQueryData(invoiceKeys.detail(id), invoice)
      await invalidateInvoiceData(queryClient)
    },
  })
}

export function useSendInvoice(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => invoiceService.send(id),
    onSuccess: async (invoice: Invoice) => {
      queryClient.setQueryData(invoiceKeys.detail(id), invoice)
      await invalidateInvoiceData(queryClient)
    },
  })
}
