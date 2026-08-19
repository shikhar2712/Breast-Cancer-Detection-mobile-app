import { motion, useReducedMotion } from 'framer-motion'

import { Icon, type IconName } from './Icon'
import './Pipeline.css'

interface Step {
  icon: IconName
  title: string
  body: string
}

const STEPS: readonly Step[] = [
  {
    icon: 'wave',
    title: 'Serum panel',
    body: 'β-hCG, AFP and PD-L1 are read from the patient’s assay report.',
  },
  {
    icon: 'layers',
    title: 'Feature vector',
    body: 'The three markers are combined with age into the model’s four inputs.',
  },
  {
    icon: 'sparkle',
    title: 'On-device inference',
    body: 'The trained classifier scores all five outcome classes locally.',
  },
  {
    icon: 'target',
    title: 'Grade & guidance',
    body: 'A grade, a confidence distribution and referral guidance are returned.',
  },
] as const

/**
 * The system workflow, drawn rather than shipped as a bitmap.
 *
 * The reference Streamlit app rendered this as a PNG; as vector markup it stays
 * sharp on every density, follows the active theme, and costs nothing to load.
 */
export function Pipeline() {
  const reduceMotion = useReducedMotion()

  return (
    <ol className="pipeline">
      {STEPS.map((step, index) => (
        <motion.li
          key={step.title}
          className="pipeline__step"
          initial={reduceMotion ? false : { opacity: 0, x: -10 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.42, delay: index * 0.07, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="pipeline__rail" aria-hidden="true">
            <span className="pipeline__node">
              <Icon name={step.icon} size={16} />
            </span>
            {index < STEPS.length - 1 ? <span className="pipeline__line" /> : null}
          </span>

          <span className="pipeline__body">
            <span className="pipeline__index tnum">Step {index + 1}</span>
            <span className="pipeline__title">{step.title}</span>
            <span className="pipeline__text">{step.body}</span>
          </span>
        </motion.li>
      ))}
    </ol>
  )
}

/**
 * The model architecture: four inputs, one linear scoring layer, five classes.
 *
 * Drawn as a single SVG so the connectors land exactly on the nodes at any
 * width — laying this out as HTML columns with an SVG overlay leaves the wires
 * floating as soon as the two columns take different heights.
 *
 * Deliberately literal: this really is the whole computation the app performs,
 * so the diagram is a description rather than a decoration.
 */
export function Architecture() {
  const W = 340
  const H = 212
  // Below the caption row, not the geometric centre of the canvas.
  const MID_Y = 114

  const inputs = ['Age', 'β-hCG', 'AFP', 'PD-L1']
  const outputs = [
    { label: 'No malignancy', tone: 'clear' },
    { label: 'Grade I', tone: 'low' },
    { label: 'Grade II', tone: 'moderate' },
    { label: 'Grade III', tone: 'high' },
    { label: 'Grade IV', tone: 'severe' },
  ]

  const chip = { h: 28, inW: 92, outW: 118 }
  const inX = 2
  const outX = W - chip.outW - 2
  const coreX = 138
  const coreW = 64
  const coreH = 54

  // Stack each column around the vertical centre so both read as one row.
  const stack = (count: number, gap: number) => {
    const total = count * chip.h + (count - 1) * gap
    const top = MID_Y - total / 2
    return Array.from({ length: count }, (_, i) => top + i * (chip.h + gap))
  }

  const inY = stack(inputs.length, 14)
  const outY = stack(outputs.length, 9)

  /** Smooth connector between two points, flat at both ends. */
  const wire = (x1: number, y1: number, x2: number, y2: number) => {
    const bend = (x2 - x1) * 0.55
    return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`
  }

  return (
    <svg
      className="arch"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Four inputs feed a linear scoring layer that outputs five classes: no malignancy and grades one to four."
    >
      <text className="arch__caption" x={inX} y={12}>
        INPUTS
      </text>
      <text className="arch__caption" x={outX} y={12}>
        CLASSES
      </text>

      <g className="arch__wires">
        {inY.map((y, i) => (
          <path
            key={`in-${i}`}
            d={wire(inX + chip.inW, y + chip.h / 2, coreX, MID_Y)}
            pathLength={1}
          />
        ))}
        {outY.map((y, i) => (
          <path
            key={`out-${i}`}
            d={wire(coreX + coreW, MID_Y, outX, y + chip.h / 2)}
            pathLength={1}
          />
        ))}
      </g>

      {inY.map((y, i) => (
        <g key={inputs[i]} className="arch__node arch__node--in">
          <rect x={inX} y={y} width={chip.inW} height={chip.h} rx={7} />
          <text x={inX + chip.inW / 2} y={y + chip.h / 2}>
            {inputs[i]}
          </text>
        </g>
      ))}

      <g className="arch__core">
        <rect
          x={coreX}
          y={MID_Y - coreH / 2}
          width={coreW}
          height={coreH}
          rx={9}
        />
        <text x={coreX + coreW / 2} y={MID_Y - 8}>
          linear
        </text>
        <text x={coreX + coreW / 2} y={MID_Y + 4}>
          scoring
        </text>
        <text x={coreX + coreW / 2} y={MID_Y + 16}>
          softmax
        </text>
      </g>

      {outY.map((y, i) => (
        <g key={outputs[i].label} className="arch__node arch__node--out" data-tone={outputs[i].tone}>
          <rect x={outX} y={y} width={chip.outW} height={chip.h} rx={7} />
          <text x={outX + chip.outW / 2} y={y + chip.h / 2}>
            {outputs[i].label}
          </text>
        </g>
      ))}
    </svg>
  )
}
