import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '#/components/ui/dialog'
import { adminMediaQuery } from '#/lib/queries'
import type { MediaItem } from '#/lib/types'
import { cn } from '#/lib/utils'
import { EmptyState, SearchField } from './kit'
import { FileTypeTile, isImageType } from './media-grid'

export interface MediaPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the chosen media item; the dialog closes right after. */
  onSelect: (item: MediaItem) => void
  title?: string
}

/**
 * Modal picker over the media library (adminMediaQuery). Supports filename
 * search, single-select and double-click to confirm. Reusable for cover art,
 * project covers and inserting images into the markdown editor.
 */
export function MediaPickerDialog({
  open,
  onOpenChange,
  onSelect,
  title = 'Choose from media library',
}: MediaPickerDialogProps) {
  const { data: media = [], isLoading } = useQuery({ ...adminMediaQuery(), enabled: open })
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? media.filter((m) => m.filename.toLowerCase().includes(q)) : media
  }, [media, query])

  const selected = media.find((m) => m.key === picked) ?? null

  function choose(item: MediaItem) {
    onSelect(item)
    onOpenChange(false)
    setPicked(null)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setPicked(null)
      }}
    >
      <DialogContent
        size="lg"
        title={title}
      >
        <DialogBody>
          <SearchField value={query} onChange={setQuery} label="Search files by name" placeholder="Search by name" className="shrink-0" />

          {isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading files…</p>
          ) : filtered.length === 0 ? (
            <EmptyState title={media.length === 0 ? 'No files yet' : 'No files match'} className="py-10">
              {media.length === 0 ? 'Upload files on the Media page first.' : `Nothing found for “${query.trim()}”.`}
            </EmptyState>
          ) : (
            <div className="-m-1 grid min-h-0 auto-rows-max grid-cols-2 content-start gap-3 overflow-y-auto p-1 sm:max-h-[50dvh] sm:grid-cols-3 md:grid-cols-4">
              {filtered.map((item) => {
                const active = picked === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPicked(item.key)}
                    onDoubleClick={() => choose(item)}
                    aria-pressed={active}
                    title={item.filename}
                    className={cn(
                      'relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg border border-border bg-card text-left transition-colors hover:border-input',
                      active && 'border-foreground shadow-[inset_0_0_0_1px_var(--foreground)] hover:border-foreground',
                    )}
                  >
                    <span className="block aspect-[4/3] w-full overflow-hidden bg-muted">
                      {isImageType(item.contentType) ? (
                        <img src={item.url} alt={item.alt ?? ''} loading="lazy" className="size-full object-cover" />
                      ) : (
                        <FileTypeTile filename={item.filename} contentType={item.contentType} />
                      )}
                    </span>
                    {active ? (
                      <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-brand-on-primary">
                        <Check className="size-3" aria-hidden />
                      </span>
                    ) : null}
                    <span className="block w-full truncate px-2.5 py-1.5 text-[13px]">{item.filename}</span>
                  </button>
                )
              })}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="default" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!selected} onClick={() => selected && choose(selected)}>
            Use this file
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default MediaPickerDialog
