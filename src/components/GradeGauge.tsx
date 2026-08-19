import { motion, useReducedMotion } from 'framer-motion'

import { percent } from '../lib/format'
import { GRADES, gradeInfo } from '../model/clinical'
import './GradeGauge.css'

const SIZE = 208
const CENTRE = SIZE / 2
const RADIUS = 86
const THICKNESS = 15
const START_ANGLE = 130
const SWEEP = 280
const GAP_DEGREES = 2.2

interface GradeGaugeProps {
  label: number
  confidence: number
  /** Probability per class, aligned with GRADES. */
  probabilities: number[]
}

/**
 * The whole probability distribution wrapped around a dial.
 *
 * Each grade owns an arc segment sized by its own probability, so the ring is
 * simultaneously "which grade won" (the highlighted segment) and "by how much"
 * (its share of the ring). A single ring carries both facts without a legend.
 */
export function GradeGauge({ label, confidence, probabilities }: GradeGaugeProps) {
  const reduceMotion = useReducedMotion()
  const grade = gradeInfo(label)

  // Segments are laid out in class order so the ring reads as a severity ramp.
  let cursor = 0
  const segments = probabilities.map((probability, index) => {
    const from = cursor
    cursor += probability
    return { index, probability, from, to: cursor }
  })

  return (
    <div className="gauge" data-tone={grade.tone}>
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="gauge__svg"
        role="img"
        aria-label={`${grade.title}, ${percent(confidence, { long: true })} confidence`}
      >
        {/* Base ring, so near-zero probabilities still leave a visible groove. */}
        <path
          d={arcPath(0, 1)}
          className="gauge__base"
          strokeWidth={THICKNESS}
          fill="none"
        />

        {segments.map((segment) => {
          const tone = GRADES[segment.index].tone
          const active = GRADES[segment.index].label === label
          // Below this share the segment is thinner than its own gap and would
          // render as a smudge; the base ring already shows the position.
          if (segment.probability < 0.004) return null
          return (
            <motion.path
              key={segment.index}
              d={arcPath(segment.from, segment.to)}
              data-tone={tone}
              className="gauge__segment"
              data-active={active}
              strokeWidth={active ? THICKNESS + 5 : THICKNESS}
              fill="none"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{
                duration: 0.5,
                delay: 0.06 * segment.index,
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{ transformOrigin: `${CENTRE}px ${CENTRE}px` }}
            />
          )
        })}
      </svg>

      <div className="gauge__centre">
        <motion.span
          className="gauge__grade"
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          {grade.short}
        </motion.span>
        <motion.span
          className="gauge__confidence tnum"
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
        >
          {percent(confidence)}
        </motion.span>
        <span className="gauge__caption">confidence</span>
      </div>
    </div>
  )
}

/** Build a stroked arc spanning the fractional range [from, to] of the sweep. */
function arcPath(from: number, to: number): string {
  const fullSpan = (to - from) * SWEEP
  // Trim a gap off each end, but never invert a segment that is thinner than the gap.
  const gap = Math.min(GAP_DEGREES, fullSpan / 3)
  const startDeg = START_ANGLE + from * SWEEP + gap / 2
  const endDeg = START_ANGLE + to * SWEEP - gap / 2
  const span = endDeg - startDeg

  const start = polar(startDeg)
  const end = polar(endDeg)
  const largeArc = span > 180 ? 1 : 0

  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

function polar(degrees: number): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180
  return {
    x: CENTRE + RADIUS * Math.cos(radians),
    y: CENTRE + RADIUS * Math.sin(radians),
  }
}
