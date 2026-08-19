import { useCallback, useEffect, useMemo, useState } from 'react'

import { setHapticsEnabled } from './haptics'
import { loadPreferences, savePreferences, type Preferences } from './storage'

export type ThemeChoice = Preferences['theme']

/**
 * Owns user preferences and keeps the document in sync with them: the `data-theme`
 * attribute for CSS, the `theme-color` meta tag so the OS status bar and the PWA
 * splash match, and the haptics kill switch.
 */
export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences)

  const resolved = useResolvedTheme(prefs.theme)

  useEffect(() => {
    const root = document.documentElement
    if (prefs.theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', prefs.theme)
  }, [prefs.theme])

  useEffect(() => {
    // Keep the browser/OS chrome in step with the painted background.
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = resolved === 'dark' ? '#061417' : '#eef2f3'
  }, [resolved])

  useEffect(() => {
    setHapticsEnabled(prefs.haptics)
  }, [prefs.haptics])

  useEffect(() => {
    savePreferences(prefs)
  }, [prefs])

  const update = useCallback((patch: Partial<Preferences>) => {
    setPrefs((current) => ({ ...current, ...patch }))
  }, [])

  return useMemo(() => ({ prefs, resolved, update }), [prefs, resolved, update])
}

/** The theme actually in force, after resolving 'system' against the OS. */
function useResolvedTheme(choice: ThemeChoice): 'light' | 'dark' {
  const [systemDark, setSystemDark] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches,
  )

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  if (choice === 'system') return systemDark ? 'dark' : 'light'
  return choice
}
