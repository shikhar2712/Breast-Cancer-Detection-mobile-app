import { describe, expect, it } from 'vitest'

import { clampTo, makeScale, quantise, ticksFor } from './scale'
import { FEATURE_DOMAIN } from '../model/params'

describe('makeScale — linear', () => {
  const scale = makeScale(1, 110, 'linear')

  it('maps the domain bounds to the track ends', () => {
    expect(scale.toPosition(1)).toBe(0)
    expect(scale.toPosition(110)).toBe(1)
    expect(scale.toValue(0)).toBe(1)
    expect(scale.toValue(1)).toBe(110)
  })

  it('puts the midpoint of the domain at the middle of the track', () => {
    expect(scale.toPosition(55.5)).toBeCloseTo(0.5, 12)
  })

  it('round-trips', () => {
    for (const value of [1, 7, 33.5, 88, 110]) {
      expect(scale.toValue(scale.toPosition(value))).toBeCloseTo(value, 10)
    }
  })

  it('clamps out-of-domain input rather than extrapolating', () => {
    expect(scale.toPosition(-40)).toBe(0)
    expect(scale.toPosition(400)).toBe(1)
    expect(scale.toValue(-2)).toBe(1)
    expect(scale.toValue(9)).toBe(110)
  })
})

describe('makeScale — log', () => {
  const scale = makeScale(0.1, 500, 'log')

  it('maps the domain bounds to the track ends', () => {
    expect(scale.toPosition(0.1)).toBe(0)
    expect(scale.toPosition(500)).toBe(1)
    expect(scale.toValue(0)).toBeCloseTo(0.1, 12)
    expect(scale.toValue(1)).toBeCloseTo(500, 10)
  })

  it('round-trips', () => {
    for (const value of [0.1, 0.5, 2, 18.4, 250, 500]) {
      expect(scale.toValue(scale.toPosition(value))).toBeCloseTo(value, 8)
    }
  })

  it('gives each decade equal travel', () => {
    // 0.1 -> 1 -> 10 -> 100 are three equal steps of one decade each.
    const steps = [0.1, 1, 10, 100].map(scale.toPosition)
    const widths = [steps[1] - steps[0], steps[2] - steps[1], steps[3] - steps[2]]
    expect(widths[1]).toBeCloseTo(widths[0], 12)
    expect(widths[2]).toBeCloseTo(widths[0], 12)
  })

  it('puts the low single digits — where the model switches grades — mid-track', () => {
    // The whole point of the warp: on a linear track 2 mg/dL sits at 0.4% of the
    // travel and cannot be hit on a touchscreen.
    expect(makeScale(0.1, 500, 'linear').toPosition(2)).toBeLessThan(0.01)
    expect(scale.toPosition(2)).toBeGreaterThan(0.3)
    expect(scale.toPosition(2)).toBeLessThan(0.4)
  })
})

describe('ticksFor', () => {
  it('pins the outer ticks to the exact domain bounds', () => {
    for (const kind of ['linear', 'log'] as const) {
      for (const { min, max } of Object.values(FEATURE_DOMAIN)) {
        const ticks = ticksFor(min, max, kind)
        expect(ticks[0]).toBe(min)
        expect(ticks.at(-1)).toBe(max)
      }
    }
  })

  it('keeps PD-L1’s true maximum instead of rounding it to 200', () => {
    // Regression: a "nice number" pass over every tick reported the 0.1–300
    // track as ending at 200.
    expect(ticksFor(0.1, 300, 'log')).toEqual([0.1, 0.5, 5, 50, 300])
  })

  it('returns ascending ticks inside the domain', () => {
    const ticks = ticksFor(0.1, 500, 'log', 5)
    expect(ticks).toHaveLength(5)
    expect([...ticks].sort((a, b) => a - b)).toEqual(ticks)
    expect(Math.min(...ticks)).toBeGreaterThanOrEqual(0.1)
    expect(Math.max(...ticks)).toBeLessThanOrEqual(500)
  })
})

describe('quantise', () => {
  it('snaps to the step', () => {
    expect(quantise(52.4, 1, 1, 110)).toBe(52)
    expect(quantise(52.6, 1, 1, 110)).toBe(53)
    expect(quantise(18.44, 0.1, 0.1, 500)).toBe(18.4)
  })

  it('does not leak floating-point dust into the readout', () => {
    // 0.1-steps are the classic case: naive arithmetic yields 0.30000000000000004.
    for (const raw of [0.25, 0.35, 2.15, 7.05, 123.45]) {
      const snapped = quantise(raw, 0.1, 0.1, 500)
      expect(String(snapped)).toMatch(/^\d+(\.\d)?$/)
    }
  })

  it('never returns a value outside the domain', () => {
    expect(quantise(9999, 0.1, 0.1, 300)).toBe(300)
    expect(quantise(-50, 1, 1, 110)).toBe(1)
  })
})

describe('clampTo', () => {
  it('holds values inside the bounds', () => {
    expect(clampTo(5, 1, 10)).toBe(5)
    expect(clampTo(0, 1, 10)).toBe(1)
    expect(clampTo(99, 1, 10)).toBe(10)
  })

  it('falls back to the minimum for non-finite input', () => {
    expect(clampTo(Number.NaN, 2, 10)).toBe(2)
    expect(clampTo(Number.POSITIVE_INFINITY, 2, 10)).toBe(2)
  })
})
