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

/**
 * The Amity Centre for Artificial Intelligence lockup, shown in the app bar and
 * therefore on every screen.
 *
 * Two things this has to survive:
 *
 * - The artwork is navy type on a transparent ground, so it disappears against
 *   the dark theme. It is set on a permanent light plate rather than filtered —
 *   inverting an institutional logo misrepresents it.
 * - If the asset is absent the browser would draw a broken-image glyph in the
 *   header of every screen, so a failed load renders nothing at all.
 */
function InstitutionLogo() {
  const [failed, setFailed] = useState(false)

  if (failed) return null

  return (
    <span className="appbar__institution">
      <img
        src={AMITY_LOGO_SRC}
        alt="Amity Centre for Artificial Intelligence"
        className="appbar__institution-img"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </span>
  )
}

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

      <InstitutionLogo />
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
