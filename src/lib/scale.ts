/**
 * Slider scaling.
 *
 * β-hCG, AFP and PD-L1 all span three-and-a-half orders of magnitude, but the
 * model's decision boundaries sit in the low single digits: on a linear track
 * the entire clinically interesting region occupies the first ~1% of the thumb's
 * travel and is impossible to hit on a touchscreen. Warping those tracks
 * logarithmically gives roughly equal travel per decade, which puts real
 * precision where the model is actually sensitive.
 *
 * Age stays linear — its domain is narrow and its units are intuitive.
 */

export type ScaleKind = 'linear' | 'log'

export interface Scale {
  /** Domain value -> normalised track position, 0..1. */
  toPosition: (value: number) => number
  /** Normalised track position -> domain value. */
  toValue: (position: number) => number
}

export function makeScale(min: number, max: number, kind: ScaleKind): Scale {
  if (kind === 'log') {
    // Both bounds are strictly positive across every biomarker domain, so a
    // plain log transform is safe without an offset.
    const lo = Math.log(min)
    const hi = Math.log(max)
    return {
      toPosition: (value) => clamp01((Math.log(clampTo(value, min, max)) - lo) / (hi - lo)),
      toValue: (position) => Math.exp(lo + clamp01(position) * (hi - lo)),
    }
  }
  return {
    toPosition: (value) => clamp01((clampTo(value, min, max) - min) / (max - min)),
    toValue: (position) => min + clamp01(position) * (max - min),
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function clampTo(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

/** Snap to the input's step so the readout never shows spurious precision. */
export function quantise(value: number, step: number, min: number, max: number): number {
  const snapped = Math.round((value - min) / step) * step + min
  // Re-round to kill float drift from the division (0.30000000000000004 etc.).
  const decimals = step < 1 ? Math.ceil(-Math.log10(step)) : 0
  return clampTo(Number(snapped.toFixed(decimals)), min, max)
}

/**
 * Nicely spaced tick values for a track, honouring its scale.
 *
 * The first and last ticks are always the exact domain bounds — rounding those
 * to a "nice" number would tell the user the track ends somewhere it does not.
 * Only the interior ticks get rounded.
 */
export function ticksFor(min: number, max: number, kind: ScaleKind, count = 5): number[] {
  const scale = makeScale(min, max, kind)
  const raw = Array.from({ length: count }, (_, i) => scale.toValue(i / (count - 1)))
  return raw.map((value, i) => {
    if (i === 0) return min
    if (i === count - 1) return max
    if (kind === 'linear') return Math.round(value)
    return niceLog(value)
  })
}

/** Round to the nearest 1, 2 or 5 times a power of ten. */
function niceLog(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const normalised = value / magnitude
  const nice = normalised < 1.5 ? 1 : normalised < 3.5 ? 2 : normalised < 7.5 ? 5 : 10
  return Number((nice * magnitude).toPrecision(2))
}
