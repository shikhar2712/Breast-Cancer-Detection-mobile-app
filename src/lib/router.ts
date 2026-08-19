import { useCallback, useEffect, useState } from 'react'

/**
 * A hash router in a dozen lines.
 *
 * Hash routing rather than history routing because the same bundle has to work
 * from a static sub-path, from a Capacitor WebView over `file://`, and from an
 * installed PWA — none of which can rely on a server rewriting deep links.
 */

export const ROUTES = ['home', 'assess', 'result', 'history', 'about'] as const

export type Route = (typeof ROUTES)[number]

const DEFAULT: Route = 'home'

function parse(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split('?')[0]
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : DEFAULT
}

export function currentRoute(): Route {
  return typeof window === 'undefined' ? DEFAULT : parse(window.location.hash)
}

export interface Navigation {
  route: Route
  /** Push a route, adding a history entry so the hardware back button works. */
  go: (route: Route) => void
  /** Replace the current entry — used for redirects that should not be re-entered. */
  replace: (route: Route) => void
  back: () => void
}

export function useRouter(): Navigation {
  const [route, setRoute] = useState<Route>(currentRoute)

  useEffect(() => {
    const onChange = () => setRoute(currentRoute())
    window.addEventListener('hashchange', onChange)
    // Normalise a bare or unknown hash so the URL always names a real route.
    if (parse(window.location.hash) !== window.location.hash.replace(/^#\/?/, '')) {
      window.history.replaceState(null, '', `#/${currentRoute()}`)
    }
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const go = useCallback((next: Route) => {
    if (next === currentRoute()) return
    window.location.hash = `#/${next}`
  }, [])

  const replace = useCallback((next: Route) => {
    window.history.replaceState(null, '', `#/${next}`)
    setRoute(next)
  }, [])

  const back = useCallback(() => {
    if (window.history.length > 1) window.history.back()
    else window.location.hash = `#/${DEFAULT}`
  }, [])

  return { route, go, replace, back }
}
