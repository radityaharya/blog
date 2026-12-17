import type { MediaItem } from '#/lib/types'

/** Mirror of the server's mediaUrl() for client-side rendering. */
export function mediaKeyUrl(key: string | null | undefined): string | null {
  if (!key) return null
  if (/^https?:\/\//.test(key)) return key
  return `/media/${key}`
}

export function mediaSizeLabel(item: Pick<MediaItem, 'width' | 'height'> & { width: number | null; height: number | null }) {
  return item.width && item.height ? `${item.width} × ${item.height}` : ''
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Client-side slug preview, mirrors the server's slugify(). */
export function slugifyClient(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

export function toDateTimeLocal(ms: number | null) {
  if (!ms) return ''
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromDateTimeLocal(value: string): number | null {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

export function countWords(markdown: string) {
  return markdown.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length
}

export function copyText(text: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  try {
    document.execCommand('copy')
  } finally {
    document.body.removeChild(ta)
  }
  return Promise.resolve()
}

export function errorMessage(err: unknown) {
  if (err instanceof Error) return err.message
  return String(err)
}
