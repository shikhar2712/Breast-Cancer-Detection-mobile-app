import { motion, useReducedMotion } from 'framer-motion'
import { useState } from 'react'

import { ContributionChart, ProbabilityDistribution } from '../components/Charts'
import { GradeGauge } from '../components/GradeGauge'
import { Icon } from '../components/Icon'
import { Badge, Button, Card, CardHeader, EmptyState, ListRow } from '../components/ui'
import { SPECIALISTS, specialistSearchUrl } from '../lib/doctorSearch'
import { formatDateTime, percent } from '../lib/format'
import { downloadReport, shareReport } from '../lib/report'
import type { AssessmentRecord } from '../lib/storage'
import { BIOMARKERS, gradeInfo } from '../model/clinical'
import { predict } from '../model/inference'
import './ResultScreen.css'

export function ResultScreen({
  record,
  onNewAssessment,
  onNotify,
}: {
  record?: AssessmentRecord
  onNewAssessment: () => void
  onNotify: (message: string) => void
}) {
  const reduceMotion = useReducedMotion()
  const [busy, setBusy] = useState(false)

  if (!record) {
    return (
      <div className="screen">
        <EmptyState
          icon="pulse"
          title="No assessment yet"
          body="Run an assessment to see the grade, the confidence distribution and the biomarker breakdown."
          action={
            <Button variant="primary" icon="pulse" onClick={onNewAssessment}>
              Start assessment
            </Button>
          }
        />
      </div>
    )
  }

  // Recomputed rather than stored, so a saved record always renders against the
  // model that is actually shipping in this build.
  const result = predict(record.input)
  const grade = gradeInfo(result.label)
  const closeCall = result.confidence - result.runnerUp.probability < 0.15

  const onShare = async () => {
    setBusy(true)
    const outcome = await shareReport(record)
    setBusy(false)
    if (outcome === 'copied') onNotify('Summary copied to clipboard')
    else if (outcome === 'failed') onNotify('Could not share the summary')
  }

  return (
    <div className="screen result" data-tone={grade.tone}>
      <motion.section
        className="result__hero"
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="result__stamp">
          <Badge tone={grade.tone} icon={grade.label === 0 ? 'check-circle' : 'alert'}>
            {grade.descriptor}
          </Badge>
          <span className="meta">{formatDateTime(record.at)}</span>
        </div>

        <GradeGauge
          label={result.label}
          confidence={result.confidence}
          probabilities={result.probabilities}
        />

        {record.name.trim() ? (
          <span className="result__for">{record.name.trim()}</span>
        ) : null}
        <h1 className="result__title">{grade.title}</h1>
        <p className="result__summary">{grade.summary}</p>

        {closeCall ? (
          <div className="result__flag">
            <Icon name="alert" size={15} />
            <span>
              Close call — <strong>{gradeInfo(result.runnerUp.label).short}</strong> is
              nearly as likely at {percent(result.runnerUp.probability)}. Treat the
              grade as provisional pending histopathology.
            </span>
          </div>
        ) : null}
      </motion.section>

      <Card>
        <CardHeader
          title="Probability distribution"
          hint="How the model spread its confidence across all five classes."
          icon="layers"
        />
        <ProbabilityDistribution
          probabilities={result.probabilities}
          label={result.label}
        />
      </Card>

      <Card>
        <CardHeader
          title="What drove this result"
          hint="Exact per-input contribution to the winning class score."
          icon="target"
        />
        <ContributionChart contributions={result.contributions} label={result.label} />
      </Card>

      <Card flush>
        <CardHeader title="Inputs used" icon="wave" />
        <ul>
          {BIOMARKERS.map((meta) => (
            <li key={meta.key}>
              <ListRow
                title={meta.name}
                subtitle={meta.fullName}
                trailing={
                  <span className="result__reading tnum">
                    {record.input[meta.key]}
                    <span className="result__unit">{meta.unit}</span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      </Card>

      <Card tone={grade.tone} className="guidance">
        <CardHeader title="Recommended next step" icon="shield" />
        <p className="guidance__text">{grade.guidance}</p>
      </Card>

      <Card flush>
        <CardHeader
          title="Find a specialist"
          hint={
            record.location.trim()
              ? `Searching near ${record.location.trim()}.`
              : 'Add a location on the assessment screen to search nearby.'
          }
          icon="pin"
        />
        <ul>
          {SPECIALISTS.map((specialist) => (
            <li key={specialist.specialty}>
              <ListRow
                icon="external"
                title={specialist.role}
                subtitle={specialist.why}
                href={specialistSearchUrl(specialist.specialty, record.location)}
                trailing={<Icon name="chevron-right" size={17} className="listrow__chev" />}
              />
            </li>
          ))}
        </ul>
      </Card>

      <div className="result__actions">
        <Button icon="share" onClick={onShare} disabled={busy}>
          Share
        </Button>
        <Button icon="download" onClick={() => downloadReport(record)}>
          Export
        </Button>
      </div>

      <Button variant="primary" size="lg" block icon="refresh" onClick={onNewAssessment}>
        New assessment
      </Button>

      <p className="meta result__disclaimer">
        Generated by a research decision-support model. Not a diagnosis. Confirm with
        histopathology and imaging interpreted by a qualified clinician.
      </p>
    </div>
  )
}
