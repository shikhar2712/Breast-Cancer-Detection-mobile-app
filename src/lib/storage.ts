import type { BiomarkerInput } from '../model/inference'

/**
 * Assessment history, persisted locally.
 *
 * Everything stays in `localStorage` on the handset: no account, no sync, no
 * network. That is a deliberate design constraint — the app handles health data
 * and never needs to transmit any of it.
 */

const KEY = 'breastcare.history.v1'
const PREFS_KEY = 'breastcare.prefs.v1'
const MAX_ENTRIES = 100

export interface AssessmentRecord {
  id: string
  /** ISO 8601 timestamp. */
  at: string
  /** Optional — the patient can leave identifying fields blank. */
  name: string
  location: string
  input: BiomarkerInput
  label: number
  confidence: number
  probabilities: number[]
}

export interface Preferences {
  theme: 'system' | 'light' | 'dark'
  haptics: boolean
  /** Whether the one-time medical disclaimer has been acknowledged. */
  disclaimerAccepted: boolean
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  haptics: true,
  disclaimerAccepted: false,
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    // Corrupt or unavailable storage (private mode, quota) must not break boot.
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Out of quota or storage disabled — the session still works in memory.
  }
}

export function loadHistory(): AssessmentRecord[] {
  const records = readJson<AssessmentRecord[]>(KEY, [])
  if (!Array.isArray(records)) return []
  return records
    .filter((r) => r && typeof r.at === 'string' && typeof r.label === 'number')
    .sort((a, b) => b.at.localeCompare(a.at))
}

export function saveHistory(records: AssessmentRecord[]): void {
  writeJson(KEY, records.slice(0, MAX_ENTRIES))
}

/** Prepend a record and return the trimmed list. */
export function appendRecord(
  records: AssessmentRecord[],
  record: AssessmentRecord,
): AssessmentRecord[] {
  const next = [record, ...records].slice(0, MAX_ENTRIES)
  saveHistory(next)
  return next
}

export function removeRecord(
  records: AssessmentRecord[],
  id: string,
): AssessmentRecord[] {
  const next = records.filter((r) => r.id !== id)
  saveHistory(next)
  return next
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* nothing to do */
  }
}

export function loadPreferences(): Preferences {
  return { ...DEFAULT_PREFERENCES, ...readJson<Partial<Preferences>>(PREFS_KEY, {}) }
}

export function savePreferences(prefs: Preferences): void {
  writeJson(PREFS_KEY, prefs)
}

/** Stable id without pulling in a uuid dependency. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
