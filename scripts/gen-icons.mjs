#!/usr/bin/env bun
// Rasterizes public/brand/mark-lime.svg into the favicon / touch / PWA icons.
//   bun scripts/gen-icons.mjs
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const root = join(import.meta.dir, '..')
const svg = readFileSync(join(root, 'public/brand/mark-lime.svg'))
const out = [
  ['favicon-32.png', 32],
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512]
]
for (const [name, size] of out) {
  await sharp(svg, { density: 384 }).resize(size, size).png().toFile(join(root, 'public', name))
  console.log(`icon  ← public/${name}`)
}
