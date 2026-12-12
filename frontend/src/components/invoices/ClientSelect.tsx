import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../../services/api'
import type { Client, Page } from '../../types'
import { AnimatedSelect } from '../ui/AnimatedSelect'

export interface ClientSelectProps {
  value: number | null
  onChange: (clientId: number | null) => void
  error?: string
  disabled?: boolean
}

async function fetchClientOptions(): Promise<Page<Client>> {
  const { data } = await api.get<Page<Client>>('/clients', { params: { page_size: 100 } })
  return data
}

/** Dropdown of the current user's clients (first 100). */
export function ClientSelect({ value, onChange, error, disabled }: ClientSelectProps) {
  const { data, isLoading, isError, error: loadError } = useQuery({
    queryKey: ['clients', 'options'],
    queryFn: fetchClientOptions,
  })
  const clients = data?.items ?? []

  const options = clients.map((client) => ({
    value: client.id,
    label: client.company ? `${client.name} (${client.company})` : client.name,
  }))

  const loadMessage = isError ? getErrorMessage(loadError, 'Could not load clients') : undefined

  return (
    <div>
      <AnimatedSelect
        label="Client"
        value={value ?? ''}
        onChange={(event) => {
          const next = Number.parseInt(event.target.value, 10)
          onChange(Number.isFinite(next) ? next : null)
        }}
        placeholder={isLoading ? 'Loading clients…' : 'Select a client'}
        options={options}
        error={error ?? loadMessage}
        disabled={disabled || isLoading}
        required
      />
      {!isLoading && !isError && clients.length === 0 && (
        <p className="mt-1 text-sm text-slate-600">
          No clients yet.{' '}
          <Link to="/clients/new" className="font-medium text-brand-700 hover:underline">
            Add a client
          </Link>{' '}
          first.
        </p>
      )}
    </div>
  )
}

export default ClientSelect
