import type { SVGProps } from 'react'

/**
 * A small hand-picked icon set drawn inline.
 *
 * Inlining keeps the bundle free of an icon library, keeps every glyph on the
 * same 24-unit grid with the same 1.7 stroke, and means icons inherit
 * `currentColor` so they follow the theme without extra plumbing.
 */

export type IconName =
  | 'home'
  | 'pulse'
  | 'history'
  | 'info'
  | 'chevron-right'
  | 'chevron-left'
  | 'chevron-down'
  | 'share'
  | 'download'
  | 'trash'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'check'
  | 'check-circle'
  | 'alert'
  | 'sparkle'
  | 'pin'
  | 'external'
  | 'close'
  | 'refresh'
  | 'shield'
  | 'offline'
  | 'lock'
  | 'wave'
  | 'target'
  | 'layers'
  | 'user'

const PATHS: Record<IconName, string> = {
  home: 'M4 10.6 12 4l8 6.6V19a1.4 1.4 0 0 1-1.4 1.4h-3.2v-5.6H8.6v5.6H5.4A1.4 1.4 0 0 1 4 19z',
  pulse: 'M3 12.5h3.4l2-5.2 3 10.4 2.6-7.2 1.7 2h5.3',
  history: 'M3.6 12a8.4 8.4 0 1 0 2.6-6.06M3.4 4.4v4.2h4.2M12 8v4.4l3.2 2',
  info: 'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8zM12 11v5.2M12 7.9v.1',
  'chevron-right': 'M9.5 5.5 16 12l-6.5 6.5',
  'chevron-left': 'M14.5 5.5 8 12l6.5 6.5',
  'chevron-down': 'M5.5 9.5 12 16l6.5-6.5',
  share:
    'M12 15.5V3.8M8.2 7.4 12 3.6l3.8 3.8M5.4 13.4v5.6a1.4 1.4 0 0 0 1.4 1.4h10.4a1.4 1.4 0 0 0 1.4-1.4v-5.6',
  download:
    'M12 3.8v11.7M8.2 11.9 12 15.7l3.8-3.8M5.4 18.9a1.4 1.4 0 0 0 1.4 1.4h10.4a1.4 1.4 0 0 0 1.4-1.4',
  trash:
    'M4.6 7.2h14.8M9.6 7.2V5.4a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1v1.8M6.4 7.2l.9 12a1.4 1.4 0 0 0 1.4 1.3h6.6a1.4 1.4 0 0 0 1.4-1.3l.9-12M10.2 11v6M13.8 11v6',
  sun: 'M12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8zM12 2.6v2M12 19.4v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.6 12h2M19.4 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.4A8.4 8.4 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.4z',
  monitor:
    'M4.4 5.4h15.2a1 1 0 0 1 1 1v8.8a1 1 0 0 1-1 1H4.4a1 1 0 0 1-1-1V6.4a1 1 0 0 1 1-1zM8.6 20.4h6.8M12 16.2v4.2',
  check: 'M4.8 12.6l4.6 4.6L19.2 7.4',
  'check-circle': 'M20.4 11.2v.8a8.4 8.4 0 1 1-4.98-7.68M20.9 5.6 12 14.5l-2.6-2.6',
  alert: 'M12 8.4v4.8M12 16.4v.1M10.3 3.9 2.6 17.2a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  sparkle:
    'M12 3.4l1.9 5 5 1.9-5 1.9-1.9 5-1.9-5-5-1.9 5-1.9zM18.8 16.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z',
  pin: 'M19 10.4c0 5.3-7 11-7 11s-7-5.7-7-11a7 7 0 0 1 14 0zM12 12.6a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z',
  external: 'M14.4 4.4h5.2v5.2M19.2 4.8 11 13M17 13.6v5a1.4 1.4 0 0 1-1.4 1.4H5.8A1.4 1.4 0 0 1 4.4 18.6V8.8a1.4 1.4 0 0 1 1.4-1.4h5',
  close: 'M6.2 6.2l11.6 11.6M17.8 6.2 6.2 17.8',
  refresh:
    'M20.2 11.2a8.4 8.4 0 0 0-14.3-4.5L3.4 9.2M3.8 12.8a8.4 8.4 0 0 0 14.3 4.5l2.5-2.5M3.4 4.6v4.6h4.6M20.6 19.4v-4.6H16',
  shield: 'M12 21s7.2-3.2 7.2-9V5.9L12 3 4.8 5.9V12c0 5.8 7.2 9 7.2 9zM9.2 11.8l2 2 3.6-3.8',
  offline:
    'M3 3l18 18M8.6 16.4a4 4 0 0 1 .6-7.9M11 5.2a6.4 6.4 0 0 1 6.3 6.6 3.6 3.6 0 0 1 .9 6.6H9',
  lock: 'M6.8 10.4h10.4a1.4 1.4 0 0 1 1.4 1.4v7.2a1.4 1.4 0 0 1-1.4 1.4H6.8a1.4 1.4 0 0 1-1.4-1.4v-7.2a1.4 1.4 0 0 1 1.4-1.4zM8.6 10.4V7.6a3.4 3.4 0 0 1 6.8 0v2.8',
  wave: 'M2.8 12c1.6 0 1.6-4 3.2-4s1.6 8 3.2 8 1.6-8 3.2-8 1.6 4 3.2 4 1.6-2 3.2-2 1.6 2 1.6 2',
  target:
    'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11.4v1.2',
  layers: 'M12 3.4 3.4 7.8 12 12.2l8.6-4.4zM3.4 12.4 12 16.8l8.6-4.4M3.4 16.6 12 21l8.6-4.4',
  user: 'M19.2 20.4v-1.8a3.6 3.6 0 0 0-3.6-3.6H8.4a3.6 3.6 0 0 0-3.6 3.6v1.8M12 11.6a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6z',
}

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName
  /** Pixel size; the icon is always square. */
  size?: number
}

export function Icon({ name, size = 20, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
