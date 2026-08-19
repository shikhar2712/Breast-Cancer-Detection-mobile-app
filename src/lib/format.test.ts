import { describe, expect, it } from 'vitest'

import { compact, decimal, percent, relativeTime } from './format'

describe('percent', () => {
  it('keeps tiny probabilities visible instead of showing 0%', () => {
    expect(percent(0.0004)).toBe('<0.1%')
    expect(percent(0.0004, { long: true })).toBe('< 0.1%')
  })

  it('marks near-certainty rather than claiming 100%', () => {
    expect(percent(0.9995)).toBe('>99.9%')
    expect(percent(0.9995, { long: true })).toBe('> 99.9%')
  })

  it('shows exact zero and one plainly', () => {
    expect(percent(0)).toBe('0.0%')
    expect(percent(1)).toBe('100%')
  })

  it('uses one decimal across the ordinary range', () => {
    expect(percent(0.564)).toBe('56.4%')
    expect(percent(0.073)).toBe('7.3%')
    expect(percent(0.5)).toBe('50.0%')
  })

  it('never wraps in the compact form', () => {
    for (const p of [0, 0.00001, 0.5, 0.999, 0.99999, 1]) {
      expect(percent(p)).not.toMatch(/\s/)
    }
  })
})

describe('decimal', () => {
  it('drops trailing zeros but keeps real decimals', () => {
    expect(decimal(2)).toBe('2')
    expect(decimal(2.5)).toBe('2.5')
    expect(decimal(18.44)).toBe('18.4')
    expect(decimal(110, 0)).toBe('110')
  })
})

describe('compact', () => {
  it('abbreviates thousands', () => {
    expect(compact(500)).toBe('500')
    expect(compact(1500)).toBe('1.5k')
    expect(compact(2000)).toBe('2k')
  })

  it('keeps a decimal for sub-ten values', () => {
    expect(compact(0.1)).toBe('0.1')
    expect(compact(5)).toBe('5')
  })
})

describe('relativeTime', () => {
  const now = Date.parse('2026-08-19T12:00:00Z')
  const ago = (ms: number) => new Date(now - ms).toISOString()

  it('describes recent times relatively', () => {
    expect(relativeTime(ago(10_000), now)).toBe('just now')
    expect(relativeTime(ago(5 * 60_000), now)).toBe('5 min ago')
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe('3 h ago')
    expect(relativeTime(ago(2 * 86_400_000), now)).toBe('2 d ago')
  })

  it('falls back to an absolute date beyond a week', () => {
    expect(relativeTime(ago(30 * 86_400_000), now)).toMatch(/2026/)
  })
})
