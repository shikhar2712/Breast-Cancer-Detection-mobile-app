/**
 * Rasterise the app mark into the PNG sizes the web manifest and iOS need.
 *
 *     node tools/make_icons.mjs
 *
 * Geometry is kept in step with src/components/Logo.tsx by hand — if the ribbon
 * paths change there, change them here and re-run. Colours are literals rather
 * than CSS variables because the launcher icon is composited by the OS, outside
 * any theme.
 *
 * Three variants are produced: a rounded icon for the manifest, a maskable one
 * whose mark sits well inside Android's 80% safe zone so any crop shape (circle,
 * squircle, rounded square) stays filled, and a square apple-touch-icon since
 * iOS applies its own mask.
 */
import { mkdir, writeFile } from 'node:fs/promises'

import sharp from 'sharp'

const BG = '#0d2b33'
const ROSE = '#f07fa0'
const CYAN = '#5fd3e3'
const OUT = new URL('../public/icons/', import.meta.url)

// The ribbon, in the same 32-unit space as the in-app logo.
const RIBBON = [
  'M10.6 29.4C10.6 26 12.4 22.7 16 20.2 21 16.8 24 12.4 23 7.8 22.2 4.3 18.8 2.5 16 4.1',
  'M21.4 29.4C21.4 26 19.6 22.7 16 20.2 11 16.8 8 12.4 9 7.8 9.8 4.3 13.2 2.5 16 4.1',
]

/** @param {{size:number, inset:number, radius:number}} opts */
function markSvg({ size, inset, radius }) {
  const span = size * (1 - inset * 2)
  const offset = size * inset
  // The mark's ink spans y 2.5..29.4 of its 32-unit box; nudge it down so the
  // optical centre, not the box centre, lands in the middle of the canvas.
  const nudge = size * 0.012
  // A userSpaceOnUse gradient is resolved in the coordinate system of the element
  // that references it — which for these paths is inside the scaled group. So the
  // stops are given in the ribbon's own 32-unit space, spanning its ink extent
  // (y 2.5..29.4) so both ends of the ramp land on the mark rather than in the
  // empty margin. Canvas-space coordinates here would be silently transformed.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="r" x1="16" y1="2.5" x2="16" y2="29.4" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${ROSE}"/>
      <stop offset="1" stop-color="${CYAN}"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="${BG}"/>
  <g transform="translate(${offset} ${offset + nudge}) scale(${span / 32})" stroke="url(#r)" stroke-width="3" stroke-linecap="round" fill="none">
${RIBBON.map((d) => `    <path d="${d}"/>`).join('\n')}
  </g>
</svg>`
}

const TARGETS = [
  { file: 'icon-192.png', size: 192, inset: 0.17, radius: 42 },
  { file: 'icon-512.png', size: 512, inset: 0.17, radius: 112 },
  { file: 'icon-maskable-512.png', size: 512, inset: 0.27, radius: 0 },
  { file: 'apple-touch-icon.png', size: 180, inset: 0.18, radius: 0 },
]

await mkdir(OUT, { recursive: true })

for (const target of TARGETS) {
  const png = await sharp(Buffer.from(markSvg(target)))
    .png({ compressionLevel: 9 })
    .toBuffer()
  await writeFile(new URL(target.file, OUT), png)
  console.log(
    `${target.file.padEnd(26)} ${target.size}x${target.size}  ${(png.length / 1024).toFixed(1)} kB`,
  )
}
