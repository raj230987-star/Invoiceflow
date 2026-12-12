import { motion, type HTMLMotionProps } from 'framer-motion'
import { forwardRef, useId } from 'react'
import { errorClassName, fieldClassName, labelClassName } from './fieldStyles'

export interface AnimatedInputProps extends HTMLMotionProps<'input'> {
  label?: string
  error?: string
}

export const AnimatedInput = forwardRef<HTMLInputElement, AnimatedInputProps>(
  ({ label, error, id, className, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const errorId = `${inputId}-error`
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className={labelClassName}>
            {label}
          </label>
        )}
        <motion.input
          ref={ref}
          id={inputId}
          whileFocus={{ scale: 1.01 }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={fieldClassName(Boolean(error), className)}
          {...props}
        />
        {error && (
          <p id={errorId} className={errorClassName} role="alert">
            {error}
          </p>
        )}
      </div>
    )
  },
)
AnimatedInput.displayName = 'AnimatedInput'

export default AnimatedInput
