import { BiomarkerField } from '../components/BiomarkerField'
import { Button, Card, CardHeader, Field } from '../components/ui'
import { BIOMARKERS } from '../model/clinical'
import type { BiomarkerInput } from '../model/inference'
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
  return (
    <div className="screen assess">
      <header className="assess__intro">
        <h1>New assessment</h1>
        <p className="lede">
          Enter values from the patient’s report. Each slider’s coloured strip shows
          the grade the model returns across that marker’s full range.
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
        Analyse &amp; save
      </Button>

      <p className="meta assess__note">
        Saving keeps the assessment in this app’s local history on this device only.
      </p>
    </div>
  )
}
