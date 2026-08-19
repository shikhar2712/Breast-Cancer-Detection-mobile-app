import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useMemo, useState } from 'react'

import { SeveritySparkline } from '../components/Charts'
import { Icon } from '../components/Icon'
import { Badge, Button, Card, CardHeader, EmptyState } from '../components/ui'
import { percent, relativeTime } from '../lib/format'
import type { AssessmentRecord } from '../lib/storage'
import { BIOMARKERS, gradeInfo } from '../model/clinical'
import './HistoryScreen.css'

export function HistoryScreen({
  records,
  onOpen,
  onDelete,
  onClear,
  onStart,
}: {
  records: AssessmentRecord[]
  onOpen: (record: AssessmentRecord) => void
  onDelete: (id: string) => void
  onClear: () => void
  onStart: () => void
}) {
  const reduceMotion = useReducedMotion()
  const [confirmingClear, setConfirmingClear] = useState(false)

  // The sparkline reads left-to-right as time, so reverse the newest-first list.
  const trend = useMemo(
    () => [...records].reverse().map((r) => ({ at: r.at, label: r.label })),
    [records],
  )

  if (records.length === 0) {
    return (
      <div className="screen">
        <EmptyState
          icon="history"
          title="No saved assessments"
          body="Assessments you save are kept here on this device — never uploaded anywhere."
          action={
            <Button variant="primary" icon="pulse" onClick={onStart}>
              Start assessment
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="screen">
      <header className="stack stack-2">
        <h1>History</h1>
        <p className="lede">
          {records.length} assessment{records.length === 1 ? '' : 's'} stored locally on
          this device.
        </p>
      </header>

      {records.length > 1 ? (
        <Card>
          <CardHeader
            title="Grade trend"
            hint="Oldest to newest, plotted on the negative-to-Grade IV axis."
            icon="pulse"
          />
          <SeveritySparkline points={trend} />
        </Card>
      ) : null}

      <ul className="stack stack-3">
        <AnimatePresence initial={false}>
          {records.map((record) => {
            const grade = gradeInfo(record.label)
            return (
              <motion.li
                key={record.id}
                layout={!reduceMotion}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, height: 0, marginTop: 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <Card className="hrec" tone={grade.tone}>
                  <button
                    type="button"
                    className="hrec__main"
                    onClick={() => onOpen(record)}
                    aria-label={`Open assessment from ${relativeTime(record.at)}`}
                  >
                    <span className="hrec__bar" aria-hidden="true" />
                    <span className="grow hrec__body">
                      <span className="hrec__top">
                        <Badge tone={grade.tone}>{grade.short}</Badge>
                        <span className="hrec__when">{relativeTime(record.at)}</span>
                      </span>
                      <span className="hrec__title">
                        {record.name.trim() || grade.descriptor}
                      </span>
                      <span className="hrec__stats tnum">
                        {percent(record.confidence)} confidence
                        {BIOMARKERS.map(
                          (meta) => ` · ${meta.name} ${record.input[meta.key]}`,
                        ).join('')}
                      </span>
                    </span>
                    <Icon name="chevron-right" size={17} className="hrec__chev" />
                  </button>

                  <button
                    type="button"
                    className="hrec__delete"
                    aria-label="Delete assessment"
                    onClick={() => onDelete(record.id)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </Card>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>

      {confirmingClear ? (
        <Card tone="severe" className="clear">
          <p className="clear__text">
            Delete all {records.length} saved assessments? This cannot be undone.
          </p>
          <div className="clear__actions">
            <Button onClick={() => setConfirmingClear(false)}>Cancel</Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                onClear()
                setConfirmingClear(false)
              }}
            >
              Delete all
            </Button>
          </div>
        </Card>
      ) : (
        <Button variant="ghost" icon="trash" block onClick={() => setConfirmingClear(true)}>
          Clear history
        </Button>
      )}
    </div>
  )
}
