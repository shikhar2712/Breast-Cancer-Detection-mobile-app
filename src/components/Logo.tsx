/**
 * The app mark: an awareness ribbon, drawn as two strokes that cross at the
 * waist and close at the top, in a rose-to-teal gradient — rose for the cause,
 * teal for the clinical/AI half of the identity.
 *
 * Drawn rather than imported so it stays crisp at every density, picks up the
 * active theme through CSS variables, and adds nothing to the asset payload.
 *
 * Deliberately just the ribbon: the app bar renders this at 26px, and any extra
 * detail (the ECG trace carried by the launcher icon, which is never smaller
 * than 180px) collapses into mush at that size.
 */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="bc-logo-ribbon" x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--brand)" />
        </linearGradient>
      </defs>
      <g stroke="url(#bc-logo-ribbon)" strokeWidth="3" strokeLinecap="round">
        <path d="M10.6 29.4C10.6 26 12.4 22.7 16 20.2 21 16.8 24 12.4 23 7.8 22.2 4.3 18.8 2.5 16 4.1" />
        <path d="M21.4 29.4C21.4 26 19.6 22.7 16 20.2 11 16.8 8 12.4 9 7.8 9.8 4.3 13.2 2.5 16 4.1" />
      </g>
    </svg>
  )
}
