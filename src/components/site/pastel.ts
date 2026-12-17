/** Shared pastel + tilt helpers for sticker-language components. */

export const PASTELS = ['bg-pink', 'bg-cyan', 'bg-lime', 'bg-yellow', 'bg-violet', 'bg-green'] as const

export const PROJECT_TONES = ['bg-pink', 'bg-yellow', 'bg-cyan', 'bg-lime', 'bg-violet'] as const

export type PastelTone = (typeof PASTELS)[number]

export function hashString(value: string) {
  let hash = 0
  for (const ch of value) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return hash
}

/** Deterministic pastel class for a tag/category string. */
export function toneFor(value: string): PastelTone {
  return PASTELS[hashString(value) % PASTELS.length]!
}

/** Deterministic pastel class for a project tile (from its name). */
export function projectTone(name: string) {
  return PROJECT_TONES[hashString(name) % PROJECT_TONES.length]!
}

export function titleLetter(title: string) {
  return title.replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase() || '#'
}

const TILE_TILTS = ['hover:-rotate-2', 'hover:rotate-[1.2deg]', 'hover:-rotate-1', 'hover:rotate-[1.6deg]'] as const

export function tiltFor(value: string) {
  return TILE_TILTS[hashString(value) % TILE_TILTS.length]!
}
