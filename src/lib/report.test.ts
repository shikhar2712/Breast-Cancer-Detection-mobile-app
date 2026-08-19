import { describe, expect, it } from 'vitest'

import { reportText } from './report'
import type { AssessmentRecord } from './storage'
import { predict } from '../model/inference'

const RECORD: AssessmentRecord = {
  id: 'test-1',
  at: '2026-08-19T09:30:00.000Z',
  name: 'A. Sharma',
  location: 'Noida, Uttar Pradesh',
  input: { age: 52, betaHcg: 18.4, afp: 9.2, pdL1: 22 },
  // Deliberately wrong stored outputs — the report must ignore them and
  // recompute, so an exported summary can never disagree with the screen.
  label: 0,
  confidence: 0.1,
  probabilities: [1, 0, 0, 0, 0],
}

describe('reportText', () => {
  const text = reportText(RECORD)
  const expected = predict(RECORD.input)

  it('reports the recomputed grade, not the stored one', () => {
    expect(expected.label).not.toBe(RECORD.label)
    expect(text).toContain('Grade II')
    expect(text).not.toContain('No malignancy indicated')
  })

  it('includes the patient details that were provided', () => {
    expect(text).toContain('A. Sharma')
    expect(text).toContain('Noida, Uttar Pradesh')
  })

  it('lists every input with its unit', () => {
    expect(text).toContain('Age        : 52 years')
    expect(text).toContain('β-hCG      : 18.4 mg/dL')
    expect(text).toContain('AFP        : 9.2 mg/dL')
    expect(text).toContain('PD-L1      : 22 mg/L')
  })

  it('includes one distribution row per class', () => {
    for (const short of ['Negative', 'Grade I', 'Grade II', 'Grade III', 'Grade IV']) {
      expect(text).toContain(short)
    }
  })

  it('carries the citation and the disclaimer', () => {
    expect(text).toContain('10.1016/j.cmpb.2024.108349')
    expect(text).toContain('DISCLAIMER')
    expect(text).toContain('is not a')
  })

  it('omits optional fields that were left blank', () => {
    const anonymous = reportText({ ...RECORD, name: '  ', location: '' })
    expect(anonymous).not.toContain('Patient    :')
    expect(anonymous).not.toContain('Location   :')
    expect(anonymous).toContain('MODEL OUTPUT')
  })
})
