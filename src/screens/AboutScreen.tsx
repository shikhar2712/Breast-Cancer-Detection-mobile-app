import { Architecture } from '../components/Pipeline'
import { Icon } from '../components/Icon'
import { Badge, Card, CardHeader, ListRow, Segmented, Switch } from '../components/ui'
import type { Preferences } from '../lib/storage'
import { BIOMARKERS, FEATURE_LEVERAGE, GRADES, STUDY } from '../model/clinical'
import { percent } from '../lib/format'
import { FEATURE_DOMAIN } from '../model/params'
import './AboutScreen.css'

const THEME_OPTIONS = [
  { value: 'system' as const, label: 'System', icon: 'monitor' as const },
  { value: 'light' as const, label: 'Light', icon: 'sun' as const },
  { value: 'dark' as const, label: 'Dark', icon: 'moon' as const },
]

export function AboutScreen({
  prefs,
  onPrefsChange,
  version,
}: {
  prefs: Preferences
  onPrefsChange: (patch: Partial<Preferences>) => void
  version: string
}) {
  return (
    <div className="screen">
      <header className="stack stack-2">
        <h1>About</h1>
        <p className="lede">
          What the model is, what it measures and where it came from.
        </p>
      </header>

      <Card>
        <CardHeader title="Settings" icon="monitor" />
        <div className="stack stack-4">
          <div className="stack stack-2">
            <span className="setting__label">Appearance</span>
            <Segmented
              label="Appearance"
              options={THEME_OPTIONS}
              value={prefs.theme}
              onChange={(theme) => onPrefsChange({ theme })}
            />
          </div>
          <div className="row-between">
            <div className="grow">
              <span className="setting__label">Haptic feedback</span>
              <p className="setting__hint">
                Subtle vibration on slider steps and actions, where the device
                supports it.
              </p>
            </div>
            <Switch
              label="Haptic feedback"
              checked={prefs.haptics}
              onChange={(haptics) => onPrefsChange({ haptics })}
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Model architecture"
          hint="Four inputs, a linear scoring layer, five outcome classes."
          icon="layers"
        />
        <Architecture />
      </Card>

      <Card>
        <CardHeader
          title="Abstract"
          hint="From the study this app implements."
          icon="info"
        />
        <div className="stack stack-4">
          <div className="abstract">
            <h4>Background</h4>
            <p>
              Breast cancer remains a leading cause of female mortality worldwide,
              exacerbated by limited awareness and inadequate screening and treatment
              resources. Accurate, early diagnosis is crucial to survival and to
              effective treatment.
            </p>
          </div>
          <div className="abstract">
            <h4>Objectives</h4>
            <p>
              To develop an artificial-intelligence model that predicts breast cancer
              and its histopathological grades by integrating multiple biomarkers with
              subject age, improving diagnostic accuracy and prognostication.
            </p>
          </div>
          <div className="abstract">
            <h4>Methods</h4>
            <p>
              An ensemble machine-learning framework integrating three biomarkers —
              beta human chorionic gonadotropin (β-hCG), programmed cell death ligand 1
              (PD-L1) and alpha-fetoprotein (AFP) — alongside subject age.
              Hyperparameters were optimised with Particle Swarm Optimisation, minority
              oversampling was used to mitigate overfitting, and performance was
              validated with five-fold cross-validation.
            </p>
          </div>
        </div>
      </Card>

      <Card flush>
        <CardHeader
          title="Inputs"
          hint="What each marker is, and how much leverage it has on the result."
          icon="wave"
        />
        <ul>
          {BIOMARKERS.map((meta) => {
            const domain = FEATURE_DOMAIN[meta.feature]
            const leverage = FEATURE_LEVERAGE[meta.feature]
            return (
              <li key={meta.key} className="marker">
                <div className="marker__head">
                  <div className="grow">
                    <h4 className="marker__name">
                      {meta.name}
                      <span className="marker__full">{meta.fullName}</span>
                    </h4>
                  </div>
                  <Badge>{`${domain.min}–${domain.max} ${meta.unit}`}</Badge>
                </div>
                <p className="marker__about">{meta.about}</p>
                <div className="marker__leverage">
                  <span className="marker__leverage-track">
                    <span
                      className="marker__leverage-fill"
                      style={{ width: `${Math.max(leverage * 100, 2)}%` }}
                    />
                  </span>
                  <span className="marker__leverage-value tnum">
                    {percent(leverage)} leverage
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
        <p className="marker__footnote">
          Leverage is measured from the model itself: the widest swing a marker can
          produce in any class score across its full input range, relative to the
          strongest marker.
        </p>
      </Card>

      <Card flush>
        <CardHeader
          title="Outcome classes"
          hint="The five classes the model can return."
          icon="target"
        />
        <ul>
          {GRADES.map((grade) => (
            <li key={grade.label} className="gradeitem" data-tone={grade.tone}>
              <span className="gradeitem__dot" aria-hidden="true" />
              <div className="grow">
                <h4 className="gradeitem__title">{grade.title}</h4>
                <p className="gradeitem__body">{grade.summary}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="marker__footnote">
          Routine clinical practice grades invasive breast cancer I–III on the
          Nottingham system. This model follows the four-grade scheme used in the
          source study, so its Grade IV class has no direct Nottingham equivalent.
        </p>
      </Card>

      <Card>
        <CardHeader title="Privacy" icon="lock" />
        <ul className="stack stack-3">
          {[
            'Inference runs entirely on this device — no request is made to any server.',
            'Saved assessments live in this app’s local storage and are never uploaded.',
            'Names and locations are optional; a location is only ever used to build a maps search you tap yourself.',
            'Clearing history from the History screen removes every stored record immediately.',
          ].map((line) => (
            <li key={line} className="privacy">
              <Icon name="check" size={15} />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card flush>
        <CardHeader title="Reference" icon="info" />
        <div className="citation">
          <p className="citation__text">
            {STUDY.authors}, “{STUDY.title},” <em>{STUDY.journal}</em>, {STUDY.volume},{' '}
            {STUDY.date}. doi: {STUDY.doi}
          </p>
        </div>
        <ListRow
          icon="external"
          title="View full paper"
          subtitle={STUDY.doi}
          href={STUDY.url}
          trailing={<Icon name="chevron-right" size={17} className="listrow__chev" />}
        />
      </Card>

      <footer className="colophon">
        <span className="colophon__title">BreastCare AI</span>
        <span className="meta">
          Version {version} · Amity Centre for Artificial Intelligence
        </span>
        <span className="meta">
          Research decision support. Not a diagnostic device.
        </span>
      </footer>
    </div>
  )
}
