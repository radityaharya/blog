/** Public URL for an R2 object key, served by the /media/$ route. */
export function mediaUrl(key: string | null | undefined): string | null {
  if (!key) return null
  if (/^https?:\/\//.test(key)) return key
  return `/media/${key}`
}
