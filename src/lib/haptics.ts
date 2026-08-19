/**
 * Light haptic feedback.
 *
 * `navigator.vibrate` is available in Android browsers and inside a Capacitor
 * WebView, and absent on iOS Safari — every call is therefore best-effort and
 * silently does nothing where the platform has no vibration motor exposed.
 */

type Pattern = 'tick' | 'select' | 'success' | 'warning'

const PATTERNS: Record<Pattern, number | number[]> = {
  tick: 8,
  select: 14,
  success: [16, 44, 22],
  warning: [24, 40, 24, 40, 34],
}

let enabled = true

export function setHapticsEnabled(value: boolean): void {
  enabled = value
}

export function haptic(pattern: Pattern = 'select'): void {
  if (!enabled) return
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(PATTERNS[pattern])
  } catch {
    // A vibration failure must never interrupt an interaction.
  }
}
