import { motion, useReducedMotion } from 'framer-motion'

import { StatusPill } from '../components/AppShell'
import { Icon } from '../components/Icon'
import { Pipeline } from '../components/Pipeline'
import { Button, Card, CardHeader, ListRow } from '../components/ui'
import { relativeTime } from '../lib/format'
import { percent } from '../lib/format'
import type { AssessmentRecord } from '../lib/storage'
import { gradeInfo } from '../model/clinical'
import './HomeScreen.css'

const HIGHLIGHTS = [
  {
    icon: 'target' as const,
    title: 'Precision grading',
    body: 'Estimates histopathological grade, not just presence — the signal that drives treatment intensity.',
  },
  {
    icon: 'layers' as const,
    title: 'Integrative analysis',
    body: 'Combines three serum biomarkers with patient age to sharpen both diagnosis and prognosis.',
  },
  {
    icon: 'shield' as const,
    title: 'Decision support',
    body: 'Surfaces a full confidence distribution so clinicians can see how firm each call is.',
  },
]

export function HomeScreen({
  onStart,
  latest,
  onOpenLatest,
}: {
  onStart: () => void
  latest?: AssessmentRecord
  onOpenLatest: () => void
}) {
  const reduceMotion = useReducedMotion()

  return (
    <div className="screen">
      <motion.section
        className="hero"
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <span className="hero__eyebrow">
          <Icon name="sparkle" size={13} />
          AI decision support
        </span>

        <h1 className="hero__title">
          Breast cancer detection
          <span className="hero__title-accent">and grade prediction</span>
        </h1>

        <p className="hero__lede">
          Enter a serum biomarker panel and patient age. The model scores all five
          outcome classes on your device and returns a grade with its confidence.
        </p>

        <div className="hero__pills">
          <StatusPill icon="lock">On-device</StatusPill>
          <StatusPill icon="offline">Works offline</StatusPill>
          <StatusPill icon="shield">No data leaves</StatusPill>
        </div>

        <Button variant="primary" size="lg" block iconAfter="chevron-right" onClick={onStart}>
          Start assessment
        </Button>
      </motion.section>

      {latest ? (
        <Card flush>
          <CardHeader
            title="Most recent"
            hint={relativeTime(latest.at)}
            icon="history"
          />
          <ListRow
            title={gradeInfo(latest.label).title}
            subtitle={`${percent(latest.confidence)} confidence${latest.name.trim() ? ` · ${latest.name.trim()}` : ''}`}
            tone={gradeInfo(latest.label).tone}
            icon="pulse"
            onClick={onOpenLatest}
            trailing={<Icon name="chevron-right" size={17} className="listrow__chev" />}
          />
        </Card>
      ) : null}

      <section>
        <div className="section-title">
          <h2>How it works</h2>
        </div>
        <Card>
          <Pipeline />
        </Card>
      </section>

      <section>
        <div className="section-title">
          <h2>Clinical relevance</h2>
        </div>
        <div className="stack stack-3">
          {HIGHLIGHTS.map((item) => (
            <Card key={item.title}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <span className="highlight__icon">
                  <Icon name={item.icon} size={17} />
                </span>
                <div className="grow">
                  <h3 className="highlight__title">{item.title}</h3>
                  <p className="highlight__body">{item.body}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="section-title">
          <h2>Background</h2>
        </div>
        <Card>
          <p className="overview">
            Breast cancer remains a leading contributor to female mortality worldwide,
            and its impact is compounded by limited awareness, uneven access to
            screening and constrained treatment resources. Early, precise diagnosis
            is decisive for survival and for choosing proportionate treatment. This
            app implements a model that integrates a panel of serum biomarkers with
            patient age to predict both the presence of malignancy and its
            histopathological grade.
          </p>
        </Card>
      </section>

      <Card className="disclaimer" tone="moderate">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <span className="disclaimer__icon">
            <Icon name="alert" size={16} />
          </span>
          <p className="disclaimer__text">
            <strong>Research and decision support only.</strong> Output from this
            model is not a diagnosis. Histopathology and imaging interpreted by a
            qualified clinician remain the only basis for diagnosis and treatment.
          </p>
        </div>
      </Card>
    </div>
  )
}
