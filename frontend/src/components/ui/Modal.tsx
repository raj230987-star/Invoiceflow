import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useId, type ReactNode } from 'react'
import { GradientButton, type ButtonVariant } from './GradientButton'

export interface ModalProps {
  open: boolean
  title: string
  children?: ReactNode
  onClose: () => void
  /** When provided, a confirm button is rendered. */
  onConfirm?: () => void
  confirmLabel?: string
  cancelLabel?: string
  confirmVariant?: ButtonVariant
  loading?: boolean
}

/** Accessible modal dialog, primarily used as a confirm dialog. */
export function Modal({
  open,
  title,
  children,
  onClose,
  onConfirm,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  loading = false,
}: ModalProps) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, loading, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            aria-hidden="true"
            onClick={loading ? undefined : onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h2 id={titleId} className="text-lg font-semibold text-slate-900">
              {title}
            </h2>
            {children && <div className="mt-3 text-sm text-slate-600">{children}</div>}
            <div className="mt-6 flex justify-end gap-3">
              <GradientButton variant="secondary" onClick={onClose} disabled={loading}>
                {cancelLabel}
              </GradientButton>
              {onConfirm && (
                <GradientButton variant={confirmVariant} onClick={onConfirm} loading={loading}>
                  {confirmLabel}
                </GradientButton>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default Modal
