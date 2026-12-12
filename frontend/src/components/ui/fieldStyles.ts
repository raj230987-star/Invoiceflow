import { cn } from '../../lib/cn'

/** Shared class names for form fields (input, select, textarea). */
export function fieldClassName(hasError: boolean, className?: string): string {
  return cn(
    'w-full rounded-xl border-2 bg-white px-4 py-2.5 text-slate-900 placeholder:text-slate-400 outline-none transition-colors',
    'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-100',
    hasError ? 'border-red-500' : 'border-slate-200',
    className,
  )
}

export const labelClassName = 'mb-1 block text-sm font-medium text-slate-700'
export const errorClassName = 'mt-1 text-sm text-red-600'
