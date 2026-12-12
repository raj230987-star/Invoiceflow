import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clientService } from '../services/clientService'
import type { Client, ClientCreatePayload, ClientListParams, ClientUpdatePayload } from '../types'

/** Query keys for the clients module. */
export const clientKeys = {
  all: ['clients'] as const,
  list: (params: ClientListParams) => ['clients', params] as const,
  detail: (id: number) => ['client', id] as const,
  // Starts with 'invoices' so the invoices module's ['invoices'] invalidation refreshes it.
  invoices: (id: number) => ['invoices', 'by-client', id] as const,
}

/** Paginated, searchable client list. */
export function useClients(params: ClientListParams = {}) {
  return useQuery({
    queryKey: clientKeys.list(params),
    queryFn: () => clientService.list(params),
    placeholderData: keepPreviousData,
  })
}

/** One client with its invoice summary. */
export function useClient(id: number | undefined) {
  return useQuery({
    queryKey: clientKeys.detail(id ?? 0),
    queryFn: () => clientService.get(id as number),
    enabled: id !== undefined && Number.isInteger(id) && id > 0,
  })
}

/** Invoices belonging to one client. */
export function useClientInvoices(id: number | undefined) {
  return useQuery({
    queryKey: clientKeys.invoices(id ?? 0),
    queryFn: () => clientService.listInvoices(id as number),
    enabled: id !== undefined && Number.isInteger(id) && id > 0,
  })
}

export function useCreateClient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ClientCreatePayload) => clientService.create(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: clientKeys.all })
    },
  })
}

export function useUpdateClient(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ClientUpdatePayload) => clientService.update(id, payload),
    onSuccess: async (client: Client) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clientKeys.all }),
        queryClient.invalidateQueries({ queryKey: clientKeys.detail(client.id) }),
        // Invoice lists and recent invoices show the client's name.
        queryClient.invalidateQueries({ queryKey: ['invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['invoice'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    },
  })
}

export function useDeleteClient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => clientService.remove(id),
    onSuccess: async (_data, id) => {
      queryClient.removeQueries({ queryKey: clientKeys.detail(id) })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clientKeys.all }),
        // Deleting a client also removes its draft invoices.
        queryClient.invalidateQueries({ queryKey: ['invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    },
  })
}
