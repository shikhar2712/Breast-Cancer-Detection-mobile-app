import { describe, expect, it } from 'vitest'

import golden from './__fixtures__/golden.json'
import {
  clampToDomain,
  decisionFunction,
  predict,
  predictProbabilities,
  softmax,
  type BiomarkerInput,
} from './inference'
import { CLASS_LABELS, FEATURE_ORDER } from './params'

/**
 * The fixtures in `__fixtures__/golden.json` are produced by running the real
 * `model/breastcancer.pkl` through scikit-learn (see tools/extract_model.py).
 * These tests are the contract that the TypeScript port is not an approximation
 * of the published model but a faithful reimplementation of it.
 */

const TOLERANCE = 1e-9

function asInput([age, betaHcg, afp, pdL1]: number[]): BiomarkerInput {
  return { age, betaHcg, afp, pdL1 }
}

describe('fixture integrity', () => {
  it('was generated for the feature order the app uses', () => {
    expect(golden.featureOrder).toEqual([...FEATURE_ORDER])
  })

  it('was generated for the class labels the app uses', () => {
    expect(golden.classes).toEqual([...CLASS_LABELS])
  })
})

describe('parity with scikit-learn: predict()', () => {
  it('reproduces every prediction on the exhaustive input grid', () => {
    const [ages, betaHcgs, afps, pdL1s] = golden.grid.axes
    const expected = golden.grid.predictions
    const total = ages.length * betaHcgs.length * afps.length * pdL1s.length
    expect(expected).toHaveLength(total)

    const mismatches: string[] = []
    let i = 0
    // Row-major order, matching Python's itertools.product.
    for (const age of ages) {
      for (const betaHcg of betaHcgs) {
        for (const afp of afps) {
          for (const pdL1 of pdL1s) {
            const got = predict({ age, betaHcg, afp, pdL1 }).label
            const want = Number(expected[i])
            if (got !== want) {
              mismatches.push(
                `[${age}, ${betaHcg}, ${afp}, ${pdL1}] expected ${want}, got ${got}`,
              )
            }
            i += 1
          }
        }
      }
    }

    expect(mismatches).toEqual([])
    expect(i).toBe(total)
  })

  it('reproduces predictions on randomly sampled inputs', () => {
    for (const sample of golden.samples) {
      expect(predict(asInput(sample.x)).label).toBe(sample.pred)
    }
  })
})

describe('parity with scikit-learn: predict_proba() and decision_function()', () => {
  it('reproduces class probabilities to 1e-9', () => {
    for (const sample of golden.samples) {
      const got = predictProbabilities(asInput(sample.x))
      expect(got).toHaveLength(sample.proba.length)
      got.forEach((p, k) => {
        expect(Math.abs(p - sample.proba[k])).toBeLessThan(TOLERANCE)
      })
    }
  })

  it('reproduces raw decision scores to 1e-9', () => {
    for (const sample of golden.samples) {
      const got = decisionFunction(asInput(sample.x))
      got.forEach((d, k) => {
        expect(Math.abs(d - sample.decision[k])).toBeLessThan(TOLERANCE)
      })
    }
  })
})

describe('softmax', () => {
  it('produces a normalised distribution', () => {
    const p = softmax([1, 2, 3, 4, 5])
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
    expect(Math.min(...p)).toBeGreaterThan(0)
  })

  it('stays finite for the largest logits the domain can produce', () => {
    // β-hCG = 500 with the grade-IV weight gives logits in the hundreds; a naive
    // exp() would overflow to Infinity and yield NaN probabilities.
    const p = softmax([0, 300, -300, 291, 250])
    expect(p.every(Number.isFinite)).toBe(true)
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
    expect(p[1]).toBeGreaterThan(0.99)
  })

  it('is invariant to a constant shift', () => {
    const a = softmax([0.5, -1.25, 3])
    const b = softmax([100.5, 98.75, 103])
    a.forEach((p, i) => expect(p).toBeCloseTo(b[i], 12))
  })
})

describe('derived UI quantities', () => {
  const input: BiomarkerInput = { age: 50, betaHcg: 2, afp: 6, pdL1: 4 }

  it('reports probabilities that sum to one', () => {
    const { probabilities } = predict(input)
    expect(probabilities.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
  })

  it('reports confidence as the winning class probability', () => {
    const { label, confidence, probabilities } = predict(input)
    expect(confidence).toBe(probabilities[CLASS_LABELS.indexOf(label as never)])
    expect(confidence).toBe(Math.max(...probabilities))
  })

  it('picks a runner-up that is distinct from and no larger than the winner', () => {
    const { label, confidence, runnerUp } = predict(input)
    expect(runnerUp.label).not.toBe(label)
    expect(runnerUp.probability).toBeLessThanOrEqual(confidence)
  })

  it('attributes contributions to every feature, ordered by magnitude', () => {
    const { contributions } = predict(input)
    expect(contributions).toHaveLength(FEATURE_ORDER.length)
    expect(new Set(contributions.map((c) => c.feature)).size).toBe(FEATURE_ORDER.length)

    const magnitudes = contributions.map((c) => Math.abs(c.contribution))
    expect([...magnitudes].sort((a, b) => b - a)).toEqual(magnitudes)

    const shares = contributions.reduce((sum, c) => sum + c.share, 0)
    expect(shares).toBeCloseTo(1, 12)
  })

  it('scores a one-sided distribution as more certain than a flat one', () => {
    // A mid-range β-hCG sits near a decision boundary; a large one does not.
    const nearBoundary = predict({ age: 50, betaHcg: 2.6, afp: 2, pdL1: 1.5 })
    const decisive = predict({ age: 50, betaHcg: 400, afp: 2, pdL1: 1.5 })
    expect(decisive.uncertainty).toBeLessThan(nearBoundary.uncertainty)
    expect(decisive.uncertainty).toBeGreaterThanOrEqual(0)
    expect(nearBoundary.uncertainty).toBeLessThanOrEqual(1)
  })
})

describe('clampToDomain', () => {
  it('holds values inside the trained range', () => {
    expect(clampToDomain('Age', 400)).toBe(110)
    expect(clampToDomain('Age', -5)).toBe(1)
    expect(clampToDomain('Beta_HCG', 250)).toBe(250)
    expect(clampToDomain('PD-L1', 999)).toBe(300)
  })

  it('falls back to the minimum for non-finite input', () => {
    expect(clampToDomain('AFP', Number.NaN)).toBe(0.1)
    expect(clampToDomain('AFP', Number.POSITIVE_INFINITY)).toBe(0.1)
  })
})
