#!/usr/bin/env python3
"""Extract the trained scikit-learn model into TypeScript + parity fixtures.

The mobile app performs inference on-device, so the model's learned parameters
are transpiled into `src/model/params.ts`. This script is the single source of
truth for that file: re-run it whenever `model/breastcancer.pkl` changes.

    pip install joblib numpy scikit-learn
    python tools/extract_model.py

Outputs
-------
src/model/params.ts                  learned weights, as a typed TS module
src/model/__fixtures__/golden.json   sklearn-generated parity fixtures

The fixtures let `src/model/inference.test.ts` assert that the TypeScript
implementation reproduces scikit-learn's `predict` and `predict_proba` to
within 1e-9, so the app can never silently diverge from the published model.
"""

from __future__ import annotations

import itertools
import json
import pathlib
import re
import warnings

warnings.filterwarnings("ignore")

import joblib  # noqa: E402
import numpy as np  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
PKL = ROOT / "model" / "breastcancer.pkl"
PARAMS_TS = ROOT / "src" / "model" / "params.ts"
FIXTURE = ROOT / "src" / "model" / "__fixtures__" / "golden.json"

# Input domains, matching the sliders of the original Streamlit application.
DOMAIN = {
    "Age": (1.0, 110.0),
    "Beta_HCG": (0.1, 500.0),
    "AFP": (0.1, 500.0),
    "PD-L1": (0.1, 300.0),
}

# Deterministic grid: exhaustive over a spread of clinically plausible values.
GRID = {
    "Age": [1, 18, 25, 33, 41, 50, 62, 74, 88, 99, 110],
    "Beta_HCG": [0.1, 0.5, 1.0, 2.5, 5.0, 12.0, 30.0, 75.0, 180.0, 350.0, 500.0],
    "AFP": [0.1, 0.8, 2.0, 6.0, 15.0, 40.0, 95.0, 210.0, 500.0],
    "PD-L1": [0.1, 0.6, 1.5, 4.0, 11.0, 28.0, 70.0, 160.0, 300.0],
}

N_RANDOM = 600
SEED = 20240819


def trained_with_version(path: pathlib.Path) -> str:
    """Recover the scikit-learn version the pickle was written with.

    `BaseEstimator.__setstate__` consumes `_sklearn_version` on load, so it is not
    readable from the live object; it is still present in the pickle stream.
    """
    match = re.search(
        rb"_sklearn_version.{0,8}?(\d+\.\d+(?:\.\d+)?)", path.read_bytes(), re.S
    )
    return match.group(1).decode() if match else "unknown"


def f(x: float) -> str:
    """Round-trippable float literal."""
    return repr(float(x))


def main() -> None:
    model = joblib.load(PKL)

    names = [str(n) for n in model.feature_names_in_]
    classes = [int(c) for c in model.classes_]
    coef = np.asarray(model.coef_, dtype=float)
    intercept = np.asarray(model.intercept_, dtype=float)

    assert coef.shape == (len(classes), len(names)), coef.shape
    assert intercept.shape == (len(classes),), intercept.shape

    # ---------------------------------------------------------------- params.ts
    coef_rows = ",\n".join(
        "  [" + ", ".join(f(v) for v in row) + "]" for row in coef
    )
    trained_with = trained_with_version(PKL)
    ts = f'''// AUTO-GENERATED — do not edit by hand.
// Source: model/breastcancer.pkl  ·  Generator: tools/extract_model.py
//
// A multinomial logistic regression (trained with scikit-learn {trained_with};
// solver={model.solver!r}, penalty={model.penalty!r}, C={model.C}) that predicts
// breast cancer presence and histopathological grade from three biomarkers and age.
//
// Because the estimator is linear, its exact decision rule is a few dot products.
// Transpiling the learned parameters lets the app run inference on-device with no
// Python runtime, no network round-trip and no patient data leaving the handset.

/** Order of the feature vector. Must match `feature_names_in_` from training. */
export const FEATURE_ORDER = [
{chr(10).join(f"  {json.dumps(n)}," for n in names)}
] as const

export type FeatureName = (typeof FEATURE_ORDER)[number]

/** Class labels: 0 = no malignancy detected, 1..4 = histopathological grade I..IV. */
export const CLASS_LABELS = [{", ".join(str(c) for c in classes)}] as const

/** `coef_` — one row of per-feature weights per class. Shape: {coef.shape[0]}x{coef.shape[1]}. */
export const COEFFICIENTS: readonly (readonly number[])[] = [
{coef_rows},
]

/** `intercept_` — one bias term per class. */
export const INTERCEPTS: readonly number[] = [
  {", ".join(f(v) for v in intercept)},
]

/** Valid input ranges, mirroring the sliders of the reference Streamlit app. */
export const FEATURE_DOMAIN: Record<FeatureName, {{ min: number; max: number }}> = {{
{chr(10).join(f"  {json.dumps(n)}: {{ min: {f(DOMAIN[n][0])}, max: {f(DOMAIN[n][1])} }}," for n in names)}
}}
'''
    PARAMS_TS.parent.mkdir(parents=True, exist_ok=True)
    PARAMS_TS.write_text(ts)
    print(f"wrote {PARAMS_TS.relative_to(ROOT)}")

    # -------------------------------------------------------------- fixtures
    grid_rows = list(itertools.product(*(GRID[n] for n in names)))
    grid_x = np.asarray(grid_rows, dtype=float)
    grid_pred = model.predict(grid_x)
    # One digit per grid point, in itertools.product order — exhaustive and compact.
    grid_digits = "".join(str(int(p)) for p in grid_pred)

    rng = np.random.default_rng(SEED)
    rand_x = np.column_stack(
        [rng.uniform(*DOMAIN[n], N_RANDOM) for n in names]
    )
    rand_pred = model.predict(rand_x)
    rand_proba = model.predict_proba(rand_x)
    rand_dec = model.decision_function(rand_x)

    fixture = {
        "_comment": "Generated by tools/extract_model.py from model/breastcancer.pkl. "
        "Consumed by src/model/inference.test.ts to assert TS/sklearn parity.",
        "seed": SEED,
        "featureOrder": names,
        "classes": classes,
        "grid": {
            "axes": [GRID[n] for n in names],
            # Predicted class per grid point, in row-major (itertools.product) order.
            "predictions": grid_digits,
        },
        "samples": [
            {
                "x": [float(v) for v in rand_x[i]],
                "pred": int(rand_pred[i]),
                "proba": [float(v) for v in rand_proba[i]],
                "decision": [float(v) for v in rand_dec[i]],
            }
            for i in range(rand_x.shape[0])
        ],
    }
    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE.write_text(json.dumps(fixture, separators=(",", ":")))
    print(
        f"wrote {FIXTURE.relative_to(ROOT)} "
        f"({len(grid_digits)} grid points + {N_RANDOM} random samples)"
    )

    counts = dict(zip(*(a.tolist() for a in np.unique(grid_pred, return_counts=True))))
    print(f"grid class distribution: {counts}")


if __name__ == "__main__":
    main()
