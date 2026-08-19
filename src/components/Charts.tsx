import { motion, useReducedMotion } from 'framer-motion'

import { decimal, percent } from '../lib/format'
import { BIOMARKERS, GRADES, gradeInfo } from '../model/clinical'
import type { FeatureContribution } from '../model/inference'
import './Charts.css'

/* --- Probability distribution -------------------------------------------- */

/**
 * One bar per class. The original app reported only the winning grade; showing
 * the full distribution is what tells a clinician whether the call was decisive
 * or a coin toss between two adjacent grades.
 */
export function ProbabilityDistribution({
  probabilities,
  label,
}: {
  probabilities: number[]
  label: number
}) {
  const reduceMotion = useReducedMotion()

  return (
    <ul className="dist">
      {GRADES.map((grade, index) => {
        const probability = probabilities[index] ?? 0
        const active = grade.label === label
        return (
          <li key={grade.label} className="dist__row" data-tone={grade.tone} data-active={active}>
            <span className="dist__label">{grade.short}</span>
            <span className="dist__track">
              <motion.span
                className="dist__bar"
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${Math.max(probability * 100, probability > 0 ? 1.5 : 0)}%` }}
                transition={{
                  duration: 0.62,
                  delay: 0.05 * index,
                  ease: [0.16, 1, 0.3, 1],
                }}
              />
            </span>
            <span className="dist__value tnum">{percent(probability)}</span>
          </li>
        )
      })}
    </ul>
  )
}

/* --- Feature contributions ----------------------------------------------- */

/**
 * Signed per-feature drivers of the winning class, as a diverging bar chart.
 *
 * For a linear model this is not an approximation: the winning class's logit is
 * exactly the intercept plus the sum of these `weight x value` terms, so the
 * chart is a complete account of why the model chose what it chose.
 */
export function ContributionChart({
  contributions,
  label,
}: {
  contributions: FeatureContribution[]
  label: number
}) {
  const reduceMotion = useReducedMotion()
  const grade = gradeInfo(label)
  const peak = Math.max(...contributions.map((c) => Math.abs(c.contribution)), 1e-9)

  return (
    <div className="contrib" data-tone={grade.tone}>
      <ul className="contrib__list">
        {contributions.map((item, index) => {
          const magnitude = Math.abs(item.contribution) / peak
          const positive = item.contribution >= 0
          const meta = BIOMARKERS.find((b) => b.feature === item.feature)
          return (
            <li key={item.feature} className="contrib__row">
              <span className="contrib__head">
                <span className="contrib__name">{meta?.name ?? item.feature}</span>
                <span className="contrib__reading tnum">
                  {decimal(item.value, 1)}
                  <span className="contrib__unit">{meta?.unit}</span>
                </span>
              </span>

              <span className="contrib__track">
                <span className="contrib__axis" aria-hidden="true" />
                <motion.span
                  className="contrib__bar"
                  data-sign={positive ? 'up' : 'down'}
                  initial={reduceMotion ? false : { width: 0 }}
                  animate={{ width: `${magnitude * 50}%` }}
                  transition={{
                    duration: 0.55,
                    delay: 0.06 * index,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              </span>

              <span className="contrib__value tnum" data-sign={positive ? 'up' : 'down'}>
                {positive ? '+' : '−'}
                {Math.abs(item.contribution).toFixed(2)}
              </span>
            </li>
          )
        })}
      </ul>

      <p className="contrib__legend">
        Signed contribution to the <strong>{grade.short}</strong> score, in logits.
        Bars to the right pushed the model toward this result; bars to the left
        pushed against it.
      </p>
    </div>
  )
}

/* --- History sparkline ---------------------------------------------------- */

/**
 * Severity over time. Points are plotted on the 0..4 grade axis with the tone of
 * their own grade, so a worsening or improving trend is visible at a glance.
 */
export function SeveritySparkline({
  points,
}: {
  /** Oldest first. */
  points: { at: string; label: number }[]
}) {
  const width = 300
  const height = 76
  // Left pad clears the axis labels; the vertical pad keeps the top and bottom
  // dots fully inside the box.
  const padX = 30
  const padY = 9

  if (points.length === 0) return null

  const stepX = points.length > 1 ? (width - padX - 8) / (points.length - 1) : 0
  const scaleY = (label: number) =>
    height - padY - (label / 4) * (height - padY * 2)

  const coords = points.map((point, i) => ({
    x: padX + (points.length > 1 ? i * stepX : (width - padX - 8) / 2),
    y: scaleY(point.label),
    label: point.label,
  }))

  const line = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')

  const baseline = scaleY(0)
  const area = `${line} L ${coords.at(-1)!.x.toFixed(1)} ${baseline} L ${coords[0].x.toFixed(1)} ${baseline} Z`

  return (
    <svg
      className="spark"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Grade trend across ${points.length} assessments, from ${GRADES[points[0].label].short} to ${GRADES[points.at(-1)!.label].short}`}
    >
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--brand)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* One rule per grade level, so a point's height is readable as a grade
          rather than just a relative wiggle. */}
      {GRADES.map((grade) => (
        <g key={grade.label}>
          <line
            className="spark__rule"
            x1={26}
            x2={width - padX}
            y1={scaleY(grade.label)}
            y2={scaleY(grade.label)}
          />
          <text className="spark__axis" x={0} y={scaleY(grade.label)}>
            {grade.label === 0 ? 'neg' : `G${grade.label}`}
          </text>
        </g>
      ))}
      {points.length > 1 ? (
        <>
          <path d={area} fill="url(#spark-fill)" />
          <path
            d={line}
            fill="none"
            stroke="var(--brand)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      ) : null}
      {coords.map((c, i) => (
        <circle
          key={i}
          cx={c.x}
          cy={c.y}
          r="3.4"
          className="spark__dot"
          data-tone={GRADES[c.label].tone}
        />
      ))}
    </svg>
  )
}
