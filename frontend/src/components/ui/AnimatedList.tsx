import { motion, type Variants } from 'framer-motion'
import { Children, isValidElement, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface AnimatedListProps {
  children: ReactNode
  className?: string
  itemClassName?: string
  /** Delay between items, in seconds. */
  stagger?: number
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
}

export function AnimatedList({ children, className, itemClassName, stagger = 0.06 }: AnimatedListProps) {
  const containerVariants: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: stagger } },
  }
  return (
    <motion.ul initial="hidden" animate="visible" variants={containerVariants} className={cn('space-y-3', className)}>
      {Children.toArray(children).map((child, index) => (
        <motion.li
          key={isValidElement(child) && child.key != null ? child.key : index}
          variants={itemVariants}
          className={itemClassName}
        >
          {child}
        </motion.li>
      ))}
    </motion.ul>
  )
}

export default AnimatedList
