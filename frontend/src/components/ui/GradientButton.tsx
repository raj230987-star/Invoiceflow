import { motion, type HTMLMotionProps } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Spinner } from './Spinner'

export type ButtonVariant = 'primary' | 'secondary' | 'danger'

export interface GradientButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: ReactNode
  variant?: ButtonVariant
  loading?: boolean
  fullWidth?: boolean
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'text-white bg-linear-to-r from-brand-600 to-accent-500 shadow-md shadow-brand-500/30 hover:shadow-lg hover:shadow-brand-500/40 focus-visible:ring-brand-500',
  secondary:
    'text-slate-700 bg-white border border-slate-300 shadow-sm hover:bg-slate-50 hover:border-slate-400 focus-visible:ring-slate-400',
  danger:
    'text-white bg-linear-to-r from-red-600 to-rose-500 shadow-md shadow-red-500/30 hover:shadow-lg focus-visible:ring-red-500',
}

export function GradientButton({
  children,
  variant = 'primary',
  loading = false,
  fullWidth = false,
  disabled,
  className,
  type = 'button',
  ...props
}: GradientButtonProps) {
  const isDisabled = disabled || loading
  return (
    <motion.button
      type={type}
      whileHover={isDisabled ? undefined : { scale: 1.02, y: -2 }}
      whileTap={isDisabled ? undefined : { scale: 0.98 }}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-shadow',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-60',
        variants[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading && <Spinner size="sm" label="Loading" />}
      {children}
    </motion.button>
  )
}

export default GradientButton
