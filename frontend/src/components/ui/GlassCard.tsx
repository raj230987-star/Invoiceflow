import { motion, type HTMLMotionProps } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface GlassCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode
  /** Lift the card on hover (default true). */
  hoverable?: boolean
}

export function GlassCard({ children, className, hoverable = true, ...props }: GlassCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      whileHover={hoverable ? { y: -4, boxShadow: '0 20px 40px -16px rgb(88 28 135 / 0.25)' } : undefined}
      className={cn(
        'rounded-2xl border border-slate-200/80 bg-white/70 p-6 shadow-lg shadow-slate-200/60 backdrop-blur-lg',
        className,
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export default GlassCard
