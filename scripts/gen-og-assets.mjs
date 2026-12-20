#!/usr/bin/env bun
// Copies the WOFF fonts used by the OG renderer (src/server/og.ts) into public/og-assets/.
// Satori reads WOFF but not WOFF2, so these are separate from the site's WOFF2 fonts.
//   bun scripts/gen-og-assets.mjs
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

const fonts = [
  ['@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff', 'bricolage-grotesque-700.woff'],
  ['@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff', 'instrument-sans-400.woff'],
  ['@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff', 'instrument-sans-600.woff'],
  ['@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff', 'jetbrains-mono-500.woff']
]

mkdirSync(join(root, 'public/og-assets'), { recursive: true })
for (const [src, dst] of fonts) {
  copyFileSync(join(root, 'node_modules', src), join(root, 'public/og-assets', dst))
  console.log(`font  ← public/og-assets/${dst}`)
}
