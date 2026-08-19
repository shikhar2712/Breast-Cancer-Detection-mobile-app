import { motion } from 'framer-motion'

import { Icon } from './Icon'
import { Logo } from './Logo'
import { Button } from './ui'
import './DisclaimerGate.css'

const POINTS = [
  {
    icon: 'alert' as const,
    title: 'Not a diagnosis',
    body: 'This app implements a research model. Its output is a statistical estimate, never a clinical diagnosis.',
  },
  {
    icon: 'shield' as const,
    title: 'A clinician decides',
    body: 'Histopathology and imaging interpreted by a qualified professional remain the only basis for diagnosis and treatment.',
  },
  {
    icon: 'lock' as const,
    title: 'Your data stays here',
    body: 'Everything is computed and stored on this device. Nothing is uploaded to any server.',
  },
]

/**
 * A one-time acknowledgement shown before first use.
 *
 * A tool that outputs cancer grades should say plainly what it is before anyone
 * reads a number off it, and the acknowledgement is recorded so it is asked once
 * rather than nagging on every launch.
 */
export function DisclaimerGate({ onAccept }: { onAccept: () => void }) {
  return (
    <div className="gate">
      <motion.div
        className="gate__panel"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="gate__brand">
          <Logo size={40} />
          <div>
            <h1 className="gate__title">BreastCare AI</h1>
            <p className="gate__sub">Amity Centre for Artificial Intelligence</p>
          </div>
        </div>

        <ul className="gate__points">
          {POINTS.map((point, index) => (
            <motion.li
              key={point.title}
              className="gate__point"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.36,
                delay: 0.12 + index * 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              <span className="gate__icon">
                <Icon name={point.icon} size={16} />
              </span>
              <span>
                <strong>{point.title}</strong>
                {point.body}
              </span>
            </motion.li>
          ))}
        </ul>

        <Button variant="primary" size="lg" block icon="check" onClick={onAccept}>
          I understand
        </Button>
      </motion.div>
    </div>
  )
}
