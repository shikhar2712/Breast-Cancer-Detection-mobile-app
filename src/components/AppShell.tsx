import { useState, type ReactNode } from 'react'

import { haptic } from '../lib/haptics'
import type { Route } from '../lib/router'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import './AppShell.css'

/* --- Institutional mark -------------------------------------------------- */

/** Served from `public/`, resolved against BASE_URL so it also works from the
 *  GitHub Pages sub-path and from a Capacitor WebView. */
const AMITY_LOGO_SRC = `${import.meta.env.BASE_URL}amity-logo.png`

/** The centre's app portal, opened when the lockup is tapped. */
const ACAI_URL = 'https://acai-apps.amity.edu:8501/'

/**
 * A dedicated institutional band above the app bar, carrying the Amity Centre
 * for Artificial Intelligence lockup on every screen, linked to the centre's
 * app portal.
 *
 * Given its own strip rather than tucked into the app bar's trailing corner:
 * the lockup is a three-line mark at roughly 4:1, so squeezed beside the
 * wordmark it needs a plate of its own and reads as a sticker. A full-width
 * band separates the two hierarchies instead of making them compete.
 *
 * The artwork is navy on a transparent ground, so it needs a light surface
 * behind it to survive the dark theme — recolouring or inverting an
 * institutional logo misrepresents it. That surface is a plate sized to the
 * logo, not the full width of the band: a full-width white strip leaves a wide
 * blank margin either side of a mark that is only ~a quarter of the screen.
 *
 * A missing asset collapses the band entirely rather than leaving an empty
 * strip or a broken-image glyph on every screen.
 */
function InstitutionBand() {
  const [failed, setFailed] = useState(false)

  if (failed) return null

  return (
    <div className="brandband">
      <a
        className="brandband__link"
        href={ACAI_URL}
        target="_blank"
        rel="noreferrer noopener"
        /* The image's alt text is the link's accessible name; this spells out
           where it goes, which the mark alone does not say. */
        aria-label="Amity Centre for Artificial Intelligence — open the centre's app portal"
        onClick={() => haptic('select')}
      >
        <img
          src={AMITY_LOGO_SRC}
          alt="Amity Centre for Artificial Intelligence"
          className="brandband__logo"
          decoding="async"
          onError={() => setFailed(true)}
        />
      </a>
    </div>
  )
}

export { InstitutionBand }

/* --- App bar ------------------------------------------------------------- */

export function AppBar({
  title,
  onBack,
  scrolled,
}: {
  title?: string
  onBack?: () => void
  /** Adds a hairline + blur once content has scrolled beneath the bar. */
  scrolled?: boolean
}) {
  return (
    <header className="appbar" data-scrolled={scrolled ? 'true' : 'false'}>
      {onBack ? (
        <button
          type="button"
          className="appbar__back"
          aria-label="Go back"
          onClick={() => {
            haptic('tick')
            onBack()
          }}
        >
          <Icon name="chevron-left" size={20} />
        </button>
      ) : (
        <span className="appbar__brand">
          <Logo size={26} />
        </span>
      )}

      <div className="appbar__titles">
        {title ? (
          <h1 className="appbar__title">{title}</h1>
        ) : (
          <span className="appbar__wordmark">BreastCare AI</span>
        )}
      </div>
    </header>
  )
}

/* --- Tab bar ------------------------------------------------------------- */

interface Tab {
  route: Route
  label: string
  icon: IconName
}

const TABS: readonly Tab[] = [
  { route: 'home', label: 'Home', icon: 'home' },
  { route: 'assess', label: 'Assess', icon: 'pulse' },
  { route: 'history', label: 'History', icon: 'history' },
  { route: 'about', label: 'About', icon: 'info' },
] as const

export function TabBar({
  route,
  onNavigate,
}: {
  route: Route
  onNavigate: (route: Route) => void
}) {
  // The result screen belongs to the assessment flow, so keep that tab lit.
  const active = route === 'result' ? 'assess' : route

  return (
    <nav className="tabbar" aria-label="Main navigation">
      {TABS.map((tab) => {
        const isActive = tab.route === active
        return (
          <button
            key={tab.route}
            type="button"
            className="tabbar__item"
            data-active={isActive}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => {
              haptic('tick')
              onNavigate(tab.route)
            }}
          >
            <span className="tabbar__icon">
              <Icon name={tab.icon} size={21} />
            </span>
            <span className="tabbar__label">{tab.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

/* --- Offline / install hints --------------------------------------------- */

export function StatusPill({
  icon,
  children,
}: {
  icon: IconName
  children: ReactNode
}) {
  return (
    <span className="statuspill">
      <Icon name={icon} size={13} />
      {children}
    </span>
  )
}
