/**
 * Build a maps search for a specialist near the patient's stated location.
 *
 * Mirrors the `doctor_search` helper in the reference Streamlit application: no
 * directory API and no third-party lookup, just a maps query the device opens
 * with its own map app. Nothing about the assessment is included in the URL.
 */
export function specialistSearchUrl(specialty: string, location: string): string {
  const where = location.trim()
  const query = where ? `${specialty} near ${where}` : specialty
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export interface Specialist {
  specialty: string
  role: string
  why: string
}

export const SPECIALISTS: readonly Specialist[] = [
  {
    specialty: 'Primary Care Provider',
    role: 'Primary care doctor',
    why: 'First point of contact — orders confirmatory tests and coordinates referrals.',
  },
  {
    specialty: 'Breast Surgical Oncologist',
    role: 'Surgical oncologist',
    why: 'Performs biopsy and surgical staging, and confirms histopathological grade.',
  },
  {
    specialty: 'Medical Oncologist',
    role: 'Medical oncologist',
    why: 'Plans systemic treatment — chemotherapy, hormone and targeted therapy.',
  },
  {
    specialty: 'Radiation Oncologist',
    role: 'Radiation oncologist',
    why: 'Assesses whether radiotherapy is indicated and designs the treatment field.',
  },
] as const
