#!/usr/bin/env bun
// Refresh the OG image renderer's static assets from Fontsource + public/stickers.
//   bun scripts/gen-og-assets.mjs
//
// - Copies the WOFF (satori supports WOFF, not WOFF2) fonts used by src/server/og.ts
//   into public/fonts/ so they can be loaded through the Cloudflare ASSETS binding.
// - Produces resized PNG mascots in public/og-assets/ (small enough to inline as
//   data URIs without bloating the render request).
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const root = join(import.meta.dir, '..')

const fonts = [
  ['@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff', 'dela-gothic-one-400.woff'],
  ['@fontsource/zen-kaku-gothic-new/files/zen-kaku-gothic-new-latin-700-normal.woff', 'zen-kaku-gothic-new-700.woff'],
  ['@fontsource/zen-kaku-gothic-new/files/zen-kaku-gothic-new-latin-900-normal.woff', 'zen-kaku-gothic-new-900.woff'],
  ['@fontsource/m-plus-1-code/files/m-plus-1-code-latin-500-normal.woff', 'm-plus-1-code-500.woff']
]

mkdirSync(join(root, 'public/fonts'), { recursive: true })
for (const [src, dst] of fonts) {
  copyFileSync(join(root, 'node_modules', src), join(root, 'public/fonts', dst))
  console.log(`font  ← public/fonts/${dst}`)
}

mkdirSync(join(root, 'public/og-assets'), { recursive: true })
for (const name of ['mascot-reading', 'mascot']) {
  const dst = join(root, 'public/og-assets', `${name}.png`)
  await sharp(join(root, 'public/stickers', `${name}.png`))
    .resize({ width: 360, withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: true })
    .toFile(dst)
  console.log(`og    ← public/og-assets/${name}.png`)
}
