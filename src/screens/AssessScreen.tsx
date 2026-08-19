import { motion, useReducedMotion } from 'framer-motion'
import { useMemo } from 'react'

import { BiomarkerField } from '../components/BiomarkerField'
import { Icon } from '../components/Icon'
import { Button, Card, CardHeader, Field } from '../components/ui'
import { percent } from '../lib/format'
import { BIOMARKERS, GRADES, gradeInfo } from '../model/clinical'
import { predict, type BiomarkerInput } from '../model/inference'
import './AssessScreen.css'

/** Log-warp the biomarker tracks; age is narrow enough to stay linear. */
const SCALE_KIND = {
  age: 'linear',
  betaHcg: 'log',
  afp: 'log',
  pdL1: 'log',
} as const

export interface PatientDetails {
  name: string
  location: string
}

export function AssessScreen({
  input,
  onInputChange,
  details,
  onDetailsChange,
  onSubmit,
  onReset,
}: {
  input: BiomarkerInput
  onInputChange: (input: BiomarkerInput) => void
  details: PatientDetails
  onDetailsChange: (details: PatientDetails) => void
  onSubmit: () => void
  onReset: () => void
}) {
  const reduceMotion = useReducedMotion()

  // Inference is four dot products, so this can run on every slider frame and
  // the preview stays live rather than waiting for a submit.
  const preview = useMemo(() => predict(input), [input])
  const grade = gradeInfo(preview.label)

  return (
    <div className="screen assess">
      <header className="assess__intro">
        <h1>New assessment</h1>
        <p className="lede">
          The prediction updates as you go. Each slider’s coloured strip shows the
          grade the model returns across that marker’s full range.
        </p>
      </header>

      <Card>
        <CardHeader
          title="Patient details"
          hint="Optional — used only to label the report on this device."
          icon="user"
        />
        <div className="stack stack-4">
          <Field
            label="Name"
            hint="optional"
            value={details.name}
            placeholder="e.g. A. Sharma"
            autoComplete="name"
            onChange={(name) => onDetailsChange({ ...details, name })}
          />
          <Field
            label="Location"
            hint="for specialist search"
            icon="pin"
            value={details.location}
            placeholder="e.g. Noida, Uttar Pradesh"
            onChange={(location) => onDetailsChange({ ...details, location })}
          />
        </div>
      </Card>

      <motion.div
        className="preview"
        data-tone={grade.tone}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="preview__head">
          <span className="preview__eyebrow">Live preview</span>
          <span className="preview__spark">
            <Icon name="sparkle" size={12} />
            updating
          </span>
        </div>

        <div className="preview__body">
          <span className="preview__dot" aria-hidden="true" />
          <div className="grow">
            <span className="preview__grade">{grade.title}</span>
            <span className="preview__meta tnum">
              {percent(preview.confidence)} confidence · next most likely{' '}
              {gradeInfo(preview.runnerUp.label).short} at{' '}
              {percent(preview.runnerUp.probability)}
            </span>
          </div>
        </div>

        <div className="preview__ramp" aria-hidden="true">
          {/* Probabilities are aligned with CLASS_LABELS, so index into GRADES
              positionally rather than assuming index === class label. */}
          {preview.probabilities.map((probability, index) => (
            <span
              key={GRADES[index].label}
              className="preview__ramp-seg"
              data-tone={GRADES[index].tone}
              data-active={GRADES[index].label === preview.label}
              style={{ flexGrow: Math.max(probability, 0.004) }}
            />
          ))}
        </div>
      </motion.div>

      <Card>
        <CardHeader
          title="Biomarker panel"
          hint="Values are held inside the range the model was trained on."
          icon="wave"
          action={
            <Button variant="ghost" icon="refresh" onClick={onReset} aria-label="Reset values">
              Reset
            </Button>
          }
        />
        <div>
          {BIOMARKERS.map((meta) => (
            <BiomarkerField
              key={meta.key}
              meta={meta}
              value={input[meta.key]}
              context={input}
              scaleKind={SCALE_KIND[meta.key]}
              onChange={(value) => onInputChange({ ...input, [meta.key]: value })}
            />
          ))}
        </div>
      </Card>


      <Button variant="primary" size="lg" block iconAfter="chevron-right" onClick={onSubmit}>
        Analyse & save
      </Button>

      <p className="meta assess__note">
        Saving keeps the assessment in this app’s local history on this device only.
      </p>
    </div>
  )
}
