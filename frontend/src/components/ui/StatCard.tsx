import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { GlassCard } from './GlassCard'

export interface StatCardProps {
  label: string
  value: ReactNode
  icon?: ReactNode
  hint?: ReactNode
  tone?: 'brand' | 'green' | 'amber' | 'red' | 'slate'
  className?: string
}

const tones: Record<NonNullable<StatCardProps['tone']>, string> = {
  brand: 'bg-brand-100 text-brand-700',
  green: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-700',
  red: 'bg-red-100 text-red-700',
  slate: 'bg-slate-100 text-slate-700',
}

export function StatCard({ label, value, icon, hint, tone = 'brand', className }: StatCardProps) {
  return (
    <GlassCard className={cn('flex items-start gap-4 p-5', className)}>
      {icon && (
        <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', tones[tone])}>{icon}</div>
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-1 truncate text-2xl font-bold text-slate-900">{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
    </GlassCard>
  )
}

export default StatCard
