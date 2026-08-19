import { AnimatePresence, motion } from 'framer-motion'

import { Icon } from './Icon'
import './Toast.css'

/** A single transient message, anchored above the tab bar. */
export function Toast({ message }: { message: string | null }) {
  return (
    <div className="toast-layer" aria-live="polite" aria-atomic="true">
      <AnimatePresence>
        {message ? (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          >
            <Icon name="check-circle" size={16} />
            <span>{message}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
