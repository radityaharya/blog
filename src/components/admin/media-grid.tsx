import {
  Check,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  Loader2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MediaItem } from '#/lib/types'
import { cn } from '#/lib/utils'

export interface PendingUpload {
  id: string
  filename: string
  size: number
  contentType: string
  previewUrl: string | null
}

export function isImageType(contentType: string) {
  return contentType.startsWith('image/')
}

export function fileIconFor(filename: string, contentType: string) {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  if (contentType.startsWith('image/')) return FileImage
  if (contentType.startsWith('audio/') || /^(mp3|wav|ogg|flac|m4a)$/.test(ext)) return FileAudio
  if (contentType.startsWith('video/') || /^(mp4|webm|mov|mkv)$/.test(ext)) return FileVideo
  if (/^(zip|tar|gz|bz2|xz|7z|rar)$/.test(ext)) return FileArchive
  if (
    contentType.startsWith('text/') ||
    /^(md|txt|csv|json|xml|yml|yaml|js|ts|tsx|jsx|css|html|py|go|rs|sh)$/.test(ext)
  ) {
    return FileText
  }
  return FileIcon
}

export function FileTypeTile({
  filename,
  contentType,
  className,
}: {
  filename: string
  contentType: string
  className?: string
}) {
  const Icon = fileIconFor(filename, contentType)
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase().slice(0, 6) : 'file'
  return (
    <span className={cn('grid size-full place-items-center bg-surface-2', className)}>
      <span className="flex flex-col items-center gap-1 text-text-2">
        <Icon className="size-7" aria-hidden="true" />
        <span className="font-mono text-[10px] font-bold lowercase">{ext}</span>
      </span>
    </span>
  )
}

const SHIMMER_CSS = `@keyframes upload-shimmer {
  0% { transform: translateX(0); }
  100% { transform: translateX(300%); }
}`

const GRID_CLASSES = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5'

/**
 * Media library thumbnail grid with pending-upload cards and roving-focus
 * keyboard navigation (arrows move the selection, Enter/Space opens it).
 */
export function MediaGrid({
  items,
  pending = [],
  selectedKey,
  onSelect,
  onOpen,
}: {
  items: MediaItem[]
  pending?: PendingUpload[]
  selectedKey: string | null
  onSelect: (key: string) => void
  onOpen: (key: string) => void
}) {
  const gridRef = useRef<HTMLUListElement | null>(null)
  const tileRefs = useRef(new Map<string, HTMLButtonElement>())
  const [columns, setColumns] = useState(2)
  const hasItems = items.length > 0

  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const measure = () => {
      const template = getComputedStyle(el).gridTemplateColumns
      const count = template.split(' ').filter((part) => part && part !== 'none').length
      if (count > 0) setColumns(count)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasItems])

  const tabbableKey = useMemo(() => {
    if (selectedKey && items.some((item) => item.key === selectedKey)) return selectedKey
    return items[0]?.key ?? null
  }, [items, selectedKey])

  const moveFocus = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, index))
      const next = items[clamped]
      if (!next) return
      onSelect(next.key)
      const el = tileRefs.current.get(next.key)
      if (el) {
        el.focus()
        el.scrollIntoView({ block: 'nearest' })
      }
    },
    [items, onSelect],
  )

  function handleTileKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const item = items[index]
    if (!item) return
    let nextIndex: number | null = null
    switch (e.key) {
      case 'ArrowRight':
        nextIndex = index + 1
        break
      case 'ArrowLeft':
        nextIndex = index - 1
        break
      case 'ArrowDown':
        nextIndex = index + columns
        break
      case 'ArrowUp':
        nextIndex = index - columns
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = items.length - 1
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        onOpen(item.key)
        return
      default:
        return
    }
    e.preventDefault()
    moveFocus(nextIndex)
  }

  return (
    <div className="flex flex-col gap-4">
      <style>{SHIMMER_CSS}</style>
      {pending.length > 0 ? (
        <ul aria-label="Uploading files" className={GRID_CLASSES}>
          {pending.map((upload) => (
            <PendingCard key={upload.id} upload={upload} />
          ))}
        </ul>
      ) : null}
      {items.length > 0 ? (
        <ul ref={gridRef} aria-label="Media files" className={GRID_CLASSES}>
          {items.map((item, index) => {
            const image = isImageType(item.contentType)
            const selected = item.key === selectedKey
            return (
              <li key={item.key} className="min-w-0">
                <button
                  ref={(el) => {
                    if (el) tileRefs.current.set(item.key, el)
                    else tileRefs.current.delete(item.key)
                  }}
                  type="button"
                  tabIndex={item.key === tabbableKey ? 0 : -1}
                  aria-pressed={selected}
                  aria-label={`${item.filename}${selected ? ', selected' : ''}`}
                  title={item.filename}
                  data-selected={selected ? 'true' : undefined}
                  onClick={() => onOpen(item.key)}
                  onKeyDown={(e) => handleTileKeyDown(e, index)}
                  className={cn(
                    'pressable group flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-2 border-line bg-surface text-left shadow-pop-1 focus-visible:shadow-pop-2',
                    selected && '-translate-x-0.5 -translate-y-0.5 border-accent shadow-pop-3',
                  )}
                >
                  <span className="relative block aspect-square w-full overflow-hidden border-b-2 border-line bg-sunken">
                    {image ? (
                      <img
                        src={item.url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className="size-full object-cover transition-transform duration-200 ease-pop group-hover:scale-[1.03]"
                      />
                    ) : (
                      <FileTypeTile filename={item.filename} contentType={item.contentType} />
                    )}
                    {selected ? (
                      <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full border-2 border-line bg-accent text-ink shadow-pop-1">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate px-2 py-1.5 font-mono text-[11px] font-bold text-text">
                    {item.filename}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function PendingCard({ upload }: { upload: PendingUpload }) {
  const Icon = fileIconFor(upload.filename, upload.contentType)
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-md border-2 border-line bg-surface shadow-pop-1">
      <span className="relative grid aspect-square w-full place-items-center overflow-hidden border-b-2 border-line bg-sunken">
        {upload.previewUrl ? (
          <img
            src={upload.previewUrl}
            alt=""
            className="size-full object-cover opacity-60"
            draggable={false}
          />
        ) : (
          <Icon className="size-8 text-text-2 opacity-60" aria-hidden="true" />
        )}
        <span className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <span
            className="absolute inset-y-0 -left-1/2 w-1/2 bg-surface/60"
            style={{ animation: 'upload-shimmer 1.1s ease-in-out infinite' }}
          />
        </span>
      </span>
      <span className="flex flex-col gap-1 px-2 py-1.5">
        <span className="truncate font-mono text-[11px] font-bold text-text">{upload.filename}</span>
        <span className="flex items-center gap-1 text-[11px] font-bold text-text-2">
          <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />
          Uploading…
        </span>
        <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
          <span
            className="block h-full w-1/2 rounded-full bg-accent"
            style={{ animation: 'upload-shimmer 1s ease-in-out infinite' }}
          />
        </span>
      </span>
    </li>
  )
}

export default MediaGrid
