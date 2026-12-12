import { useState } from 'react'
import { useUpdateAdminUser } from '../../hooks/useAdmin'
import { cn } from '../../lib/cn'
import { formatDate } from '../../lib/format'
import type { AdminUser } from '../../services/adminService'
import { getErrorMessage } from '../../services/api'

export interface UsersTableProps {
  users: AdminUser[]
  className?: string
}

interface ToggleSwitchProps {
  checked: boolean
  disabled?: boolean
  label: string
  onChange: (checked: boolean) => void
}

function ToggleSwitch({ checked, disabled, label, onChange }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-60',
        checked ? 'bg-emerald-500' : 'bg-slate-300',
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

/** Admin table of users with an active toggle (optimistic, rolled back on error). */
export function UsersTable({ users, className }: UsersTableProps) {
  const updateUser = useUpdateAdminUser()
  const [error, setError] = useState<string | null>(null)
  const pendingId = updateUser.isPending ? updateUser.variables.id : null

  const handleToggle = (user: AdminUser, isActive: boolean) => {
    setError(null)
    updateUser.mutate(
      { id: user.id, is_active: isActive },
      {
        onError: (err) => {
          setError(getErrorMessage(err, 'Could not update the user'))
        },
      },
    )
  }

  return (
    <div className={cn('w-full', className)}>
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-medium text-red-700 hover:text-red-900"
            aria-label="Dismiss error"
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/70 shadow-lg shadow-slate-200/60 backdrop-blur-lg">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50/80">
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th scope="col" className="px-4 py-3">
                User
              </th>
              <th scope="col" className="px-4 py-3">
                Business
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Clients
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Invoices
              </th>
              <th scope="col" className="px-4 py-3">
                Joined
              </th>
              <th scope="col" className="px-4 py-3">
                Active
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((user) => (
              <tr key={user.id} className={cn('transition-colors hover:bg-slate-50/60', !user.is_active && 'opacity-70')}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900">{user.full_name}</span>
                    {user.is_admin && (
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">
                        Admin
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500">{user.email}</div>
                </td>
                <td className="px-4 py-3 text-slate-700">{user.business_name ?? <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-700">{user.client_count}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-700">{user.invoice_count}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(user.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <ToggleSwitch
                      checked={user.is_active}
                      disabled={pendingId === user.id}
                      label={`${user.is_active ? 'Deactivate' : 'Activate'} ${user.email}`}
                      onChange={(checked) => handleToggle(user, checked)}
                    />
                    <span className={cn('text-xs font-medium', user.is_active ? 'text-emerald-700' : 'text-slate-500')}>
                      {user.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default UsersTable
