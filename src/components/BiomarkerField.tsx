import { useMemo, useState } from 'react'

import { haptic } from '../lib/haptics'
import { clampTo, makeScale, quantise, ticksFor, type ScaleKind } from '../lib/scale'
import { decimal, compact } from '../lib/format'
import { GRADES, biomarkerMeta, domainOf, type BiomarkerMeta } from '../model/clinical'
import { predict, type BiomarkerInput } from '../model/inference'
import { Icon } from './Icon'
import './BiomarkerField.css'

const SENSITIVITY_SAMPLES = 72

interface BiomarkerFieldProps {
  meta: BiomarkerMeta
  value: number
  onChange: (value: number) => void
  /** The rest of the inputs, so the sensitivity strip can hold them fixed. */
  context: BiomarkerInput
  /** Log-warp the track for the wide biomarker domains. */
  scaleKind?: ScaleKind
}

/**
 * One model input: a large editable readout, a scaled slider, and a strip
 * showing which grade the model would return across the whole range of this
 * marker while the other three are held at their current values.
 *
 * The strip turns an opaque linear model into something you can read at a
 * glance — you can see where the boundaries are before you drag onto them.
 */
export function BiomarkerField({
  meta,
  value,
  onChange,
  context,
  scaleKind = 'linear',
}: BiomarkerFieldProps) {
  const { min, max } = domainOf(meta)
  const scale = useMemo(() => makeScale(min, max, scaleKind), [min, max, scaleKind])
  const ticks = useMemo(() => ticksFor(min, max, scaleKind), [min, max, scaleKind])
  const [editing, setEditing] = useState<string | null>(null)

  const position = scale.toPosition(value)

  // Which grade would win at each point along this marker's range?
  const bands = useMemo(
    () => sensitivityBands(meta, context, scale),
    [meta, context, scale],
  )

  const commit = (next: number) => {
    const snapped = quantise(next, meta.step, min, max)
    if (snapped !== value) haptic('tick')
    onChange(snapped)
  }

  const nudge = (direction: 1 | -1) => {
    // Step proportionally on log tracks so the +/- buttons stay useful whether
    // the value is 0.4 or 400.
    const stride =
      scaleKind === 'log' ? Math.max(meta.step, value * 0.08) : meta.step
    commit(value + direction * stride)
  }

  const sliderId = `slider-${meta.key}`

  return (
    <div className="bmf">
      <div className="bmf__top">
        <div className="grow">
          <label className="bmf__name" htmlFor={sliderId}>
            {meta.name}
            <span className="bmf__unit">{meta.unit}</span>
          </label>
          <p className="bmf__fullname">{meta.fullName}</p>
        </div>

        <div className="bmf__readout">
          <button
            type="button"
            className="bmf__step"
            aria-label={`Decrease ${meta.name}`}
            onClick={() => nudge(-1)}
            disabled={value <= min}
          >
            <Icon name="chevron-left" size={15} />
          </button>
          <input
            className="bmf__value tnum"
            inputMode="decimal"
            aria-label={`${meta.fullName} in ${meta.unit}`}
            value={editing ?? decimal(value, meta.step < 1 ? 1 : 0)}
            onFocus={(event) => {
              setEditing(String(value))
              event.currentTarget.select()
            }}
            onChange={(event) => setEditing(event.target.value)}
            onBlur={() => {
              if (editing !== null) {
                const parsed = Number.parseFloat(editing)
                commit(Number.isNaN(parsed) ? value : clampTo(parsed, min, max))
              }
              setEditing(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
          <button
            type="button"
            className="bmf__step"
            aria-label={`Increase ${meta.name}`}
            onClick={() => nudge(1)}
            disabled={value >= max}
          >
            <Icon name="chevron-right" size={15} />
          </button>
        </div>
      </div>

      <div className="bmf__track">
        <div className="bmf__bands" aria-hidden="true">
          {bands.map((band) => (
            <span
              key={`${band.label}-${band.from}`}
              className="bmf__band"
              data-tone={GRADES[band.label].tone}
              style={{ left: `${band.from * 100}%`, width: `${(band.to - band.from) * 100}%` }}
            />
          ))}
        </div>

        <div className="bmf__fill" style={{ width: `${position * 100}%` }} aria-hidden="true" />

        <input
          id={sliderId}
          type="range"
          className="bmf__range"
          min={0}
          max={1}
          step={1 / 1000}
          value={position}
          aria-valuetext={`${decimal(value, 1)} ${meta.unit}`}
          onChange={(event) => commit(scale.toValue(Number(event.target.value)))}
        />

        <span className="bmf__thumb" style={{ left: `${position * 100}%` }} aria-hidden="true" />
      </div>

      <div className="bmf__ticks" aria-hidden="true">
        {ticks.map((tick, i) => (
          <span
            key={`${tick}-${i}`}
            className="bmf__tick tnum"
            style={{ left: `${scale.toPosition(tick) * 100}%` }}
          >
            {compact(tick)}
          </span>
        ))}
      </div>
    </div>
  )
}

interface Band {
  label: number
  from: number
  to: number
}

/**
 * Sample the model along one axis and collapse equal neighbours into runs, so
 * the strip renders a handful of `<span>`s instead of 72.
 */
function sensitivityBands(
  meta: BiomarkerMeta,
  context: BiomarkerInput,
  scale: { toValue: (position: number) => number },
): Band[] {
  const bands: Band[] = []
  for (let i = 0; i < SENSITIVITY_SAMPLES; i += 1) {
    const from = i / SENSITIVITY_SAMPLES
    const to = (i + 1) / SENSITIVITY_SAMPLES
    const probe = { ...context, [meta.key]: scale.toValue((from + to) / 2) }
    const { label } = predict(probe as BiomarkerInput)
    const last = bands.at(-1)
    if (last && last.label === label) last.to = to
    else bands.push({ label, from, to })
  }
  return bands
}

/** Convenience wrapper for callers that only hold the key. */
export function BiomarkerFieldFor({
  fieldKey,
  ...rest
}: Omit<BiomarkerFieldProps, 'meta'> & { fieldKey: BiomarkerMeta['key'] }) {
  return <BiomarkerField meta={biomarkerMeta(fieldKey)} {...rest} />
}
