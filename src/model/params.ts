// AUTO-GENERATED — do not edit by hand.
// Source: model/breastcancer.pkl  ·  Generator: tools/extract_model.py
//
// A multinomial logistic regression (trained with scikit-learn 1.4.2;
// solver='lbfgs', penalty='l2', C=1.0) that predicts
// breast cancer presence and histopathological grade from three biomarkers and age.
//
// Because the estimator is linear, its exact decision rule is a few dot products.
// Transpiling the learned parameters lets the app run inference on-device with no
// Python runtime, no network round-trip and no patient data leaving the handset.

/** Order of the feature vector. Must match `feature_names_in_` from training. */
export const FEATURE_ORDER = [
  "Age",
  "Beta_HCG",
  "AFP",
  "PD-L1",
] as const

export type FeatureName = (typeof FEATURE_ORDER)[number]

/** Class labels: 0 = no malignancy detected, 1..4 = histopathological grade I..IV. */
export const CLASS_LABELS = [0, 1, 2, 3, 4] as const

/** `coef_` — one row of per-feature weights per class. Shape: 5x4. */
export const COEFFICIENTS: readonly (readonly number[])[] = [
  [0.10305953102692264, -0.9976586915093157, 0.036210025135817295, 0.13402125798534495],
  [0.17521457145732688, -0.5839460533235304, 0.022118999475340847, -0.04231177708705754],
  [0.13638788419979736, 0.4575882420982705, -0.2921826946900705, 0.03758365466844473],
  [-0.12721774898492955, 0.5422248138366338, 0.05803158877323666, -0.014278740776871175],
  [-0.28744423769908356, 0.5817916888979133, 0.1758220813056934, -0.11501439478983955],
]

/** `intercept_` — one bias term per class. */
export const INTERCEPTS: readonly number[] = [
  -0.243810598734166, 0.3436027101580714, 0.11077734914061675, -0.036618834628028306, -0.17395062593648264,
]

/** Valid input ranges, mirroring the sliders of the reference Streamlit app. */
export const FEATURE_DOMAIN: Record<FeatureName, { min: number; max: number }> = {
  "Age": { min: 1.0, max: 110.0 },
  "Beta_HCG": { min: 0.1, max: 500.0 },
  "AFP": { min: 0.1, max: 500.0 },
  "PD-L1": { min: 0.1, max: 300.0 },
}
