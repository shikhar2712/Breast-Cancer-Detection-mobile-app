/** Number and date formatting shared across screens. */

/**
 * Percentage with adaptive precision — small probabilities stay legible instead
 * of collapsing to "0%".
 *
 * The default form is compact (`<0.1%`) so it fits the narrow value column of
 * the distribution chart without wrapping; `long` adds a non-breaking space for
 * running prose and exported reports.
 */
export function percent(value: number, opts: { long?: boolean } = {}): string {
  const pct = value * 100
  if (pct > 0 && pct < 0.1) return opts.long ? '<\u00a00.1%' : '<0.1%'
  if (pct >= 99.9 && pct < 100) return opts.long ? '>\u00a099.9%' : '>99.9%'
  const digits = pct < 99.95 ? 1 : 0
  return `${pct.toFixed(digits)}%`
}

/** Trim trailing zeros so 2.0 reads as "2" but 2.5 keeps its decimal. */
export function decimal(value: number, places = 1): string {
  const fixed = value.toFixed(places)
  return fixed.replace(/\.0+$/, '')
}

/** Compact axis labels: 500 → "500", 1500 → "1.5k". */
export function compact(value: number): string {
  if (Math.abs(value) >= 1000) return `${decimal(value / 1000, 1)}k`
  return decimal(value, value < 10 ? 1 : 0)
}

const DATE_FMT = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const TIME_FMT = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
})

export function formatDate(iso: string): string {
  return DATE_FMT.format(new Date(iso))
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  return `${DATE_FMT.format(date)} · ${TIME_FMT.format(date)}`
}

/** "just now" / "3 h ago" / "12 Aug 2026" depending on distance. */
export function relativeTime(iso: string, now = Date.now()): string {
  const elapsed = now - new Date(iso).getTime()
  const minutes = Math.round(elapsed / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} d ago`
  return formatDate(iso)
}
