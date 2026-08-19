import type { ReactNode } from 'react'

import { haptic } from '../lib/haptics'
import type { Route } from '../lib/router'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import './AppShell.css'

/* --- App bar ------------------------------------------------------------- */

export function AppBar({
  title,
  onBack,
  action,
  scrolled,
}: {
  title?: string
  onBack?: () => void
  action?: ReactNode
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
          <>
            <span className="appbar__wordmark">BreastCare AI</span>
            <span className="appbar__sub">ACAI · Amity University</span>
          </>
        )}
      </div>

      <div className="appbar__action">{action}</div>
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
