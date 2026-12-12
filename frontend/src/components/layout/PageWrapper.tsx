import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface PageWrapperProps {
  children: ReactNode
  className?: string
}

/** Fades every page in. */
export function PageWrapper({ children, className }: PageWrapperProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
      className={cn('w-full', className)}
    >
      {children}
    </motion.div>
  )
}

export default PageWrapper
