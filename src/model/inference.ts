import {
  CLASS_LABELS,
  COEFFICIENTS,
  FEATURE_DOMAIN,
  FEATURE_ORDER,
  INTERCEPTS,
  type FeatureName,
} from './params'

/** A complete set of model inputs, in domain units. */
export interface BiomarkerInput {
  /** Years. */
  age: number
  /** β-hCG, mg/dL. */
  betaHcg: number
  /** Alpha-fetoprotein, mg/dL. */
  afp: number
  /** Programmed cell death ligand 1, mg/L. */
  pdL1: number
}

/** How much one feature pushed the winning class up or down, in logits. */
export interface FeatureContribution {
  feature: FeatureName
  /** Raw value that was fed to the model. */
  value: number
  /** Learned weight for this feature under the predicted class. */
  weight: number
  /** `weight * value` — signed contribution to the predicted class's logit. */
  contribution: number
  /** Share of the total absolute contribution, 0..1. Useful for bar widths. */
  share: number
}

export interface Prediction {
  /** Winning class label: 0 = no malignancy detected, 1..4 = grade I..IV. */
  label: number
  /** Softmax probability of the winning class, 0..1. */
  confidence: number
  /** Probability for every class, aligned with `CLASS_LABELS`. */
  probabilities: number[]
  /** Pre-softmax scores, aligned with `CLASS_LABELS`. */
  decision: number[]
  /** Second-most-likely class — how close the call was. */
  runnerUp: { label: number; probability: number }
  /** Signed per-feature drivers of the winning class, largest magnitude first. */
  contributions: FeatureContribution[]
  /** Shannon entropy of the distribution, normalised to 0..1. Higher = less certain. */
  uncertainty: number
}

/** Order the input object into the vector the model was trained on. */
function toVector(input: BiomarkerInput): number[] {
  const byName: Record<FeatureName, number> = {
    Age: input.age,
    Beta_HCG: input.betaHcg,
    AFP: input.afp,
    'PD-L1': input.pdL1,
  }
  return FEATURE_ORDER.map((name) => byName[name])
}

/**
 * `LogisticRegression.decision_function` — the raw linear scores, one per class.
 */
export function decisionFunction(input: BiomarkerInput): number[] {
  const x = toVector(input)
  return COEFFICIENTS.map((row, k) => {
    let sum = INTERCEPTS[k]
    for (let j = 0; j < row.length; j += 1) sum += row[j] * x[j]
    return sum
  })
}

/**
 * Numerically stable softmax. Subtracting the max before exponentiating keeps
 * large logits (β-hCG can reach 500, so scores can reach the hundreds) from
 * overflowing to Infinity — which is exactly what scipy's implementation does.
 */
export function softmax(scores: readonly number[]): number[] {
  const max = Math.max(...scores)
  const exps = scores.map((s) => Math.exp(s - max))
  const total = exps.reduce((a, b) => a + b, 0)
  return exps.map((e) => e / total)
}

/**
 * `LogisticRegression.predict_proba` for a multinomial fit: softmax over the
 * decision function.
 */
export function predictProbabilities(input: BiomarkerInput): number[] {
  return softmax(decisionFunction(input))
}

/**
 * Full on-device inference, plus the derived quantities the UI needs.
 *
 * Matches scikit-learn's `predict` / `predict_proba` to within 1e-9 — asserted
 * against generated fixtures in `inference.test.ts`.
 */
export function predict(input: BiomarkerInput): Prediction {
  const decision = decisionFunction(input)
  const probabilities = softmax(decision)

  // argmax, resolving ties toward the lower class index like numpy does.
  let best = 0
  for (let k = 1; k < probabilities.length; k += 1) {
    if (probabilities[k] > probabilities[best]) best = k
  }

  let second = best === 0 ? 1 : 0
  for (let k = 0; k < probabilities.length; k += 1) {
    if (k !== best && probabilities[k] > probabilities[second]) second = k
  }

  const x = toVector(input)
  const weights = COEFFICIENTS[best]
  const raw = FEATURE_ORDER.map((feature, j) => ({
    feature,
    value: x[j],
    weight: weights[j],
    contribution: weights[j] * x[j],
  }))
  const totalAbs = raw.reduce((sum, c) => sum + Math.abs(c.contribution), 0)
  const contributions: FeatureContribution[] = raw
    .map((c) => ({ ...c, share: totalAbs === 0 ? 0 : Math.abs(c.contribution) / totalAbs }))
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))

  const entropy = -probabilities.reduce(
    (sum, p) => (p > 0 ? sum + p * Math.log(p) : sum),
    0,
  )

  return {
    label: CLASS_LABELS[best],
    confidence: probabilities[best],
    probabilities,
    decision,
    runnerUp: { label: CLASS_LABELS[second], probability: probabilities[second] },
    contributions,
    uncertainty: entropy / Math.log(CLASS_LABELS.length),
  }
}

/** Clamp a value into the range the model was trained and validated over. */
export function clampToDomain(feature: FeatureName, value: number): number {
  const { min, max } = FEATURE_DOMAIN[feature]
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export { CLASS_LABELS, FEATURE_DOMAIN, FEATURE_ORDER }
export type { FeatureName }
