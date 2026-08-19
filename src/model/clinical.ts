import { COEFFICIENTS, FEATURE_DOMAIN, FEATURE_ORDER, type FeatureName } from './params'

/** Presentation and clinical context for one model output class. */
export interface GradeInfo {
  label: number
  /** Short form for badges and tab bars. */
  short: string
  /** Full title used in headings. */
  title: string
  /** Histopathological descriptor. */
  descriptor: string
  /** One-line plain-language summary. */
  summary: string
  /** What this result typically means for next steps. */
  guidance: string
  /** Severity 0..4, drives colour ramp and gauge sweep. */
  severity: number
  /** CSS custom-property suffix for this grade's colour. */
  tone: 'clear' | 'low' | 'moderate' | 'high' | 'severe'
}

export const GRADES: readonly GradeInfo[] = [
  {
    label: 0,
    short: 'Negative',
    title: 'No malignancy indicated',
    descriptor: 'Benign profile',
    summary:
      'The biomarker profile does not match the malignant patterns the model was trained on.',
    guidance:
      'Continue routine screening at the interval your clinician recommends. A negative model output is not a substitute for imaging or histopathology.',
    severity: 0,
    tone: 'clear',
  },
  {
    label: 1,
    short: 'Grade I',
    title: 'Grade I — well differentiated',
    descriptor: 'Low grade',
    summary:
      'Tumour cells closely resemble normal breast tissue and tend to grow and spread slowly.',
    guidance:
      'Low-grade profiles generally carry the most favourable prognosis. Confirmatory biopsy and imaging remain essential.',
    severity: 1,
    tone: 'low',
  },
  {
    label: 2,
    short: 'Grade II',
    title: 'Grade II — moderately differentiated',
    descriptor: 'Intermediate grade',
    summary:
      'Cells differ moderately from normal breast tissue, with an intermediate rate of growth.',
    guidance:
      'Intermediate grade usually prompts a fuller staging work-up to guide adjuvant therapy decisions.',
    severity: 2,
    tone: 'moderate',
  },
  {
    label: 3,
    short: 'Grade III',
    title: 'Grade III — poorly differentiated',
    descriptor: 'High grade',
    summary:
      'Cells look markedly abnormal and divide quickly, indicating a more aggressive tumour.',
    guidance:
      'High-grade profiles warrant prompt specialist referral and complete staging without delay.',
    severity: 3,
    tone: 'high',
  },
  {
    label: 4,
    short: 'Grade IV',
    title: 'Grade IV — undifferentiated',
    descriptor: 'Highest grade',
    summary:
      'Cells retain almost no normal structure — the most aggressive pattern in this scheme.',
    guidance:
      'Treat as urgent. Immediate oncology referral and multidisciplinary review are indicated.',
    severity: 4,
    tone: 'severe',
  },
] as const

export function gradeInfo(label: number): GradeInfo {
  return GRADES.find((g) => g.label === label) ?? GRADES[0]
}

/** Descriptive metadata for one model input. */
export interface BiomarkerMeta {
  /** Key on `BiomarkerInput`. */
  key: 'age' | 'betaHcg' | 'afp' | 'pdL1'
  /** Feature name as the model knows it. */
  feature: FeatureName
  /** Display name. */
  name: string
  /** Expanded name for the detail sheet. */
  fullName: string
  /** Unit as used by the source application. */
  unit: string
  /** Slider granularity. */
  step: number
  /** A sensible starting point inside the domain. */
  initial: number
  /** What the marker is and why the model uses it. */
  about: string
}

export const BIOMARKERS: readonly BiomarkerMeta[] = [
  {
    key: 'age',
    feature: 'Age',
    name: 'Age',
    fullName: 'Patient age',
    unit: 'years',
    step: 1,
    initial: 45,
    about:
      'Age is the strongest non-modifiable risk factor for breast cancer and shifts the balance between the grades the model can assign.',
  },
  {
    key: 'betaHcg',
    feature: 'Beta_HCG',
    name: 'β-hCG',
    fullName: 'Beta human chorionic gonadotropin',
    unit: 'mg/dL',
    step: 0.1,
    initial: 2,
    about:
      'A glycoprotein hormone whose ectopic expression has been linked to tumour proliferation. It carries the largest learned weight in this model, so small changes move the result more than any other input.',
  },
  {
    key: 'afp',
    feature: 'AFP',
    name: 'AFP',
    fullName: 'Alpha-fetoprotein',
    unit: 'mg/dL',
    step: 0.1,
    initial: 4,
    about:
      'An oncofetal glycoprotein used as a serum tumour marker. In this model it refines the separation between adjacent histopathological grades.',
  },
  {
    key: 'pdL1',
    feature: 'PD-L1',
    name: 'PD-L1',
    fullName: 'Programmed cell death ligand 1',
    unit: 'mg/L',
    step: 0.1,
    initial: 3,
    about:
      'An immune-checkpoint ligand tumours use to evade T-cell response; its expression also informs immunotherapy eligibility.',
  },
] as const

export function biomarkerMeta(key: BiomarkerMeta['key']): BiomarkerMeta {
  const found = BIOMARKERS.find((b) => b.key === key)
  if (!found) throw new Error(`Unknown biomarker: ${key}`)
  return found
}

export function domainOf(meta: BiomarkerMeta): { min: number; max: number } {
  return FEATURE_DOMAIN[meta.feature]
}

/**
 * How much influence each input can exert, measured from the model itself.
 *
 * For a linear model the largest swing a feature can produce in any class logit
 * is `max_k(coef[k][j]) - min_k(coef[k][j])` times the width of its domain. The
 * values are normalised against the strongest feature so the UI can show honest
 * relative leverage instead of an invented ranking.
 */
export const FEATURE_LEVERAGE: Record<FeatureName, number> = (() => {
  const spans = FEATURE_ORDER.map((feature, j) => {
    const column = COEFFICIENTS.map((row) => row[j])
    const spread = Math.max(...column) - Math.min(...column)
    const { min, max } = FEATURE_DOMAIN[feature]
    return spread * (max - min)
  })
  const peak = Math.max(...spans)
  return Object.fromEntries(
    FEATURE_ORDER.map((feature, j) => [feature, spans[j] / peak]),
  ) as Record<FeatureName, number>
})()

/** Citation for the study the model implements. */
export const STUDY = {
  authors:
    'R. C. Joshi, P. Srivastava, R. Mishra, R. Burget, and M. K. Dutta',
  title:
    'Biomarker profiling and integrating heterogeneous models for enhanced multi-grade breast cancer prognostication',
  journal: 'Computer Methods and Programs in Biomedicine',
  volume: 'vol. 255, p. 108349',
  date: 'Oct. 2024',
  doi: '10.1016/j.cmpb.2024.108349',
  url: 'https://doi.org/10.1016/j.cmpb.2024.108349',
} as const
