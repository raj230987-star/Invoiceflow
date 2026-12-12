import { motion, type HTMLMotionProps } from 'framer-motion'
import { forwardRef, useId } from 'react'
import { errorClassName, fieldClassName, labelClassName } from './fieldStyles'

export interface AnimatedTextareaProps extends HTMLMotionProps<'textarea'> {
  label?: string
  error?: string
}

export const AnimatedTextarea = forwardRef<HTMLTextAreaElement, AnimatedTextareaProps>(
  ({ label, error, id, className, rows = 4, ...props }, ref) => {
    const generatedId = useId()
    const textareaId = id ?? generatedId
    const errorId = `${textareaId}-error`
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={textareaId} className={labelClassName}>
            {label}
          </label>
        )}
        <motion.textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          whileFocus={{ scale: 1.005 }}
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
AnimatedTextarea.displayName = 'AnimatedTextarea'

export default AnimatedTextarea
