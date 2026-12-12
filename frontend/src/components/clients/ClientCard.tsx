import { Link } from 'react-router-dom'
import type { Client } from '../../types'
import { GlassCard } from '../ui/GlassCard'

export interface ClientCardProps {
  client: Client
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : (parts[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

/** Compact clickable summary of a client, linking to its detail page. */
export function ClientCard({ client }: ClientCardProps) {
  return (
    <Link
      to={`/clients/${client.id}`}
      className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      aria-label={`View client ${client.name}`}
    >
      <GlassCard className="flex items-center gap-4 p-4 sm:p-5">
        <div
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-brand-500 to-accent-500 text-sm font-bold text-white"
        >
          {initials(client.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{client.name}</p>
          <p className="truncate text-sm text-slate-600">
            {client.company ? `${client.company} · ` : ''}
            {client.email}
          </p>
        </div>
        {client.phone && <p className="hidden shrink-0 text-sm text-slate-500 md:block">{client.phone}</p>}
        <span aria-hidden="true" className="shrink-0 text-slate-400">
          &rarr;
        </span>
      </GlassCard>
    </Link>
  )
}

export default ClientCard
