import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const formatDate = (ms: number | null | undefined) => (ms ? dateFmt.format(ms) : '—')

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
export function timeAgo(ms: number | string) {
  const t = typeof ms === 'string' ? Date.parse(ms) : ms
  const s = (t - Date.now()) / 1000
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [u, sec] of units) if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), u)
  return 'just now'
}

export const compact = (n: number) => new Intl.NumberFormat('en', { notation: 'compact' }).format(n)
