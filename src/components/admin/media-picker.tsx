import { useQuery } from '@tanstack/react-query'
import { Check, FileImage, FileText, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '#/components/ui/button'
import { DialogContent, Dialog, DialogFooter } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { adminMediaQuery } from '#/lib/queries'
import type { MediaItem } from '#/lib/types'
import { cn } from '#/lib/utils'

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
        description="Pick an uploaded file or upload a new one in the media library."
      >
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by filename"
              className="pl-9"
              aria-label="Search media"
            />
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-text-2">Loading media…</p>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <p className="text-sm font-semibold text-text-2">
                {media.length === 0 ? 'Nothing uploaded yet.' : 'No files match that search.'}
              </p>
            </div>
          ) : (
            <div className="grid max-h-[46dvh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3 md:grid-cols-4">
              {filtered.map((item) => {
                const isImage = item.contentType.startsWith('image/')
                const active = picked === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPicked(item.key)}
                    onDoubleClick={() => choose(item)}
                    aria-pressed={active}
                    className={cn( 'group relative flex cursor-pointer flex-col overflow-hidden rounded-md border border-border bg-surface text-left  transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 hover:',
                      active && 'bg-muted ring-3 ring-focus',
                    )}
                  >
                    <span className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden border-b border-border bg-sunken">
                      {isImage ? (
                        <img
                          src={item.url}
                          alt={item.alt ?? ''}
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : item.contentType.includes('svg') ? (
                        <FileImage className="size-8 text-text-2" />
                      ) : (
                        <FileText className="size-8 text-text-2" />
                      )}
                      {active ? (
                        <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full border border-foreground bg-muted text-foreground ">
                          <Check className="size-3.5" />
                        </span>
                      ) : null}
                    </span>
                    <span className="truncate px-2 py-1.5 font-mono text-[11px] font-semibold text-text">
                      {item.filename}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="default" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!selected} onClick={() => selected && choose(selected)}>
            Use selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default MediaPickerDialog
