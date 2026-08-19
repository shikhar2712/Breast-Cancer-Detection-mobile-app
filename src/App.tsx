import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { AppBar, TabBar } from './components/AppShell'
import { DisclaimerGate } from './components/DisclaimerGate'
import { Toast } from './components/Toast'
import { Button } from './components/ui'
import { haptic } from './lib/haptics'
import { useRouter, type Route } from './lib/router'
import {
  appendRecord,
  clearHistory,
  loadHistory,
  newId,
  removeRecord,
  type AssessmentRecord,
} from './lib/storage'
import { usePreferences } from './lib/useTheme'
import { BIOMARKERS } from './model/clinical'
import { predict, type BiomarkerInput } from './model/inference'
import { AboutScreen } from './screens/AboutScreen'
import { AssessScreen, type PatientDetails } from './screens/AssessScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ResultScreen } from './screens/ResultScreen'

const VERSION = __APP_VERSION__

const INITIAL_INPUT: BiomarkerInput = {
  age: 45,
  betaHcg: 2,
  afp: 4,
  pdL1: 3,
}

const TITLES: Partial<Record<Route, string>> = {
  result: 'Assessment result',
}

export default function App() {
  const reduceMotion = useReducedMotion()
  const { route, go, back } = useRouter()
  const { prefs, update } = usePreferences()

  const [history, setHistory] = useState<AssessmentRecord[]>(loadHistory)
  const [input, setInput] = useState<BiomarkerInput>(INITIAL_INPUT)
  const [details, setDetails] = useState<PatientDetails>({ name: '', location: '' })
  const [activeId, setActiveId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)

  const viewport = useRef<HTMLDivElement>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const notify = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // A route change is a new page: start it at the top with a clean app bar.
  // Deferred a frame because AnimatePresence mounts the incoming screen after
  // the outgoing one has finished exiting, and the reset has to outlive both.
  useEffect(() => {
    setScrolled(false)
    viewport.current?.scrollTo({ top: 0 })
    const frame = requestAnimationFrame(() => viewport.current?.scrollTo({ top: 0 }))
    return () => cancelAnimationFrame(frame)
  }, [route])

  const activeRecord = useMemo(
    () => history.find((record) => record.id === activeId) ?? history[0],
    [history, activeId],
  )

  const runAssessment = useCallback(() => {
    const { label, confidence, probabilities } = predict(input)
    const record: AssessmentRecord = {
      id: newId(),
      at: new Date().toISOString(),
      name: details.name,
      location: details.location,
      input,
      label,
      confidence,
      probabilities,
    }
    setHistory((current) => appendRecord(current, record))
    setActiveId(record.id)
    haptic(label === 0 ? 'success' : 'warning')
    go('result')
  }, [input, details, go])

  const openRecord = useCallback(
    (record: AssessmentRecord) => {
      setActiveId(record.id)
      go('result')
    },
    [go],
  )

  const resetInput = useCallback(() => {
    setInput(INITIAL_INPUT)
    notify('Values reset')
  }, [notify])

  const startAssessment = useCallback(() => go('assess'), [go])

  if (!prefs.disclaimerAccepted) {
    return (
      <div className="app">
        <DisclaimerGate onAccept={() => update({ disclaimerAccepted: true })} />
      </div>
    )
  }

  return (
    <div className="app">
      <AppBar
        title={TITLES[route]}
        scrolled={scrolled}
        onBack={route === 'result' ? back : undefined}
        action={
          route === 'result' ? null : (
            <Button
              variant="ghost"
              icon={prefs.theme === 'dark' ? 'moon' : prefs.theme === 'light' ? 'sun' : 'monitor'}
              aria-label="Cycle appearance"
              onClick={() => {
                const order = ['system', 'light', 'dark'] as const
                const next = order[(order.indexOf(prefs.theme) + 1) % order.length]
                update({ theme: next })
                notify(`Appearance: ${next}`)
              }}
            />
          )
        }
      />

      <div
        className="app__viewport"
        ref={viewport}
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 4)}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            key={route}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            {route === 'home' ? (
              <HomeScreen
                onStart={startAssessment}
                latest={history[0]}
                onOpenLatest={() => history[0] && openRecord(history[0])}
              />
            ) : null}

            {route === 'assess' ? (
              <AssessScreen
                input={input}
                onInputChange={setInput}
                details={details}
                onDetailsChange={setDetails}
                onSubmit={runAssessment}
                onReset={resetInput}
              />
            ) : null}

            {route === 'result' ? (
              <ResultScreen
                record={activeRecord}
                onNewAssessment={startAssessment}
                onNotify={notify}
              />
            ) : null}

            {route === 'history' ? (
              <HistoryScreen
                records={history}
                onOpen={openRecord}
                onStart={startAssessment}
                onDelete={(id) => {
                  setHistory((current) => removeRecord(current, id))
                  notify('Assessment deleted')
                }}
                onClear={() => {
                  clearHistory()
                  setHistory([])
                  setActiveId(null)
                  notify('History cleared')
                }}
              />
            ) : null}

            {route === 'about' ? (
              <AboutScreen prefs={prefs} onPrefsChange={update} version={VERSION} />
            ) : null}
          </motion.main>
        </AnimatePresence>
      </div>

      <Toast message={toast} />
      <TabBar route={route} onNavigate={go} />
    </div>
  )
}

// Keep the initial slider values and the biomarker metadata from drifting apart.
if (import.meta.env.DEV) {
  for (const meta of BIOMARKERS) {
    if (INITIAL_INPUT[meta.key] !== meta.initial) {
      console.warn(
        `Initial value for ${meta.key} (${INITIAL_INPUT[meta.key]}) does not match ` +
          `BIOMARKERS metadata (${meta.initial}).`,
      )
    }
  }
}
