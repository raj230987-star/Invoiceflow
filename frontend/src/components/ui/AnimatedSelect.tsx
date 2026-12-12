import { motion, type HTMLMotionProps } from 'framer-motion'
import { forwardRef, useId, type ReactNode } from 'react'
import { errorClassName, fieldClassName, labelClassName } from './fieldStyles'

export interface SelectOption {
  value: string | number
  label: string
}

export interface AnimatedSelectProps extends Omit<HTMLMotionProps<'select'>, 'children'> {
  children?: ReactNode
  label?: string
  error?: string
  options?: SelectOption[]
  placeholder?: string
}

export const AnimatedSelect = forwardRef<HTMLSelectElement, AnimatedSelectProps>(
  ({ label, error, options, placeholder, id, className, children, ...props }, ref) => {
    const generatedId = useId()
    const selectId = id ?? generatedId
    const errorId = `${selectId}-error`
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={selectId} className={labelClassName}>
            {label}
          </label>
        )}
        <motion.select
          ref={ref}
          id={selectId}
          whileFocus={{ scale: 1.01 }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={fieldClassName(Boolean(error), className)}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options?.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
          {children}
        </motion.select>
        {error && (
          <p id={errorId} className={errorClassName} role="alert">
            {error}
          </p>
        )}
      </div>
    )
  },
)
AnimatedSelect.displayName = 'AnimatedSelect'

export default AnimatedSelect
