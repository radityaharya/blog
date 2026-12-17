import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import {
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Sticker } from '#/components/sticker'
import { Button, buttonVariants } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { useToast } from '#/components/ui/toast'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { FileTypeTile, isImageType, MediaGrid, type PendingUpload } from '#/components/admin/media-grid'
import { UploadZone } from '#/components/admin/upload-zone'
import { copyText, errorMessage, formatBytes } from '#/components/admin/utils'
import { adminMediaQuery, qk } from '#/lib/queries'
import type { MediaItem } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'
import { adminDeleteMedia, adminUpdateMedia, adminUploadMedia } from '#/server/fns/site'

export const Route = createFileRoute('/admin/media')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminMediaQuery()),
  head: () => ({ meta: [{ title: 'Media · Admin' }] }),
  component: AdminMedia,
})

type FilterKey = 'all' | 'images' | 'other'
type SortKey = 'newest' | 'oldest' | 'largest'

const SORT_LABELS: Record<SortKey, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  largest: 'Largest first',
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function useIsDesktop() {
  const subscribe = useCallback((callback: () => void) => {
    const query = window.matchMedia('(min-width: 1024px)')
    query.addEventListener('change', callback)
    return () => query.removeEventListener('change', callback)
  }, [])
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => false,
  )
}

function AdminMedia() {
  const { data: items } = useSuspenseQuery(adminMediaQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const isDesktop = useIsDesktop()

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [sort, setSort] = useState<SortKey>('newest')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null)
  const [pending, setPending] = useState<PendingUpload[]>([])
  const previewUrls = useRef(new Set<string>())

  useEffect(() => {
    const urls = previewUrls.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [])

  const removePending = useCallback((id: string) => {
    setPending((prev) => {
      const hit = prev.find((entry) => entry.id === id)
      if (hit?.previewUrl) {
        URL.revokeObjectURL(hit.previewUrl)
        previewUrls.current.delete(hit.previewUrl)
      }
      return prev.filter((entry) => entry.id !== id)
    })
  }, [])

  const counts = useMemo(() => {
    let images = 0
    for (const item of items) if (isImageType(item.contentType)) images += 1
    return { all: items.length, images, other: items.length - images }
  }, [items])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = items.filter((item) => {
      if (filter === 'images' && !isImageType(item.contentType)) return false
      if (filter === 'other' && isImageType(item.contentType)) return false
      return !q || item.filename.toLowerCase().includes(q)
    })
    return list.sort((a, b) => {
      if (sort === 'largest') return b.size - a.size
      if (sort === 'oldest') return a.createdAt - b.createdAt
      return b.createdAt - a.createdAt
    })
  }, [items, search, filter, sort])

  const selectedItem = useMemo(
    () => (selectedKey ? items.find((item) => item.key === selectedKey) ?? null : null),
    [items, selectedKey],
  )

  const uploadMutation = useMutation({
    mutationFn: async (vars: { file: File; pendingId: string }) => {
      let width: number | null = null
      let height: number | null = null
      if (vars.file.type.startsWith('image/') && vars.file.type !== 'image/svg+xml') {
        try {
          const bitmap = await createImageBitmap(vars.file)
          width = bitmap.width
          height = bitmap.height
          bitmap.close()
        } catch {
          // dimension probing is best-effort
        }
      }
      const fd = new FormData()
      fd.append('file', vars.file)
      if (width) fd.append('width', String(width))
      if (height) fd.append('height', String(height))
      return adminUploadMedia({ data: fd })
    },
    onSuccess: (item, vars) => {
      queryClient.setQueryData<MediaItem[]>(adminMediaQuery().queryKey, (old) => {
        const list = old ?? []
        return [item, ...list.filter((entry) => entry.key !== item.key)].sort(
          (a, b) => b.createdAt - a.createdAt,
        )
      })
      removePending(vars.pendingId)
      toast.success('File uploaded', item.filename)
    },
    onError: (err, vars) => {
      removePending(vars.pendingId)
      toast.error(`Could not upload ${vars.file.name}`, errorMessage(err))
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const handleFiles = useCallback(
    (files: File[]) => {
      const accepted: File[] = []
      for (const file of files) {
        if (file.size > MAX_UPLOAD_BYTES) {
          toast.error('File is too large', `${file.name} is larger than 25 MB.`)
          continue
        }
        accepted.push(file)
      }
      if (!accepted.length) return
      const entries = accepted.map((file) => {
        const id = newId()
        const previewUrl = isImageType(file.type) ? URL.createObjectURL(file) : null
        if (previewUrl) previewUrls.current.add(previewUrl)
        const upload: PendingUpload = {
          id,
          filename: file.name,
          size: file.size,
          contentType: file.type || 'application/octet-stream',
          previewUrl,
        }
        return { file, upload }
      })
      setPending((prev) => [...entries.map((entry) => entry.upload), ...prev])
      for (const entry of entries) {
        uploadMutation.mutate({ file: entry.file, pendingId: entry.upload.id })
      }
    },
    [toast, uploadMutation],
  )

  const altMutation = useMutation({
    mutationFn: (vars: { key: string; alt: string | null }) =>
      adminUpdateMedia({ data: { key: vars.key, alt: vars.alt } }),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: adminMediaQuery().queryKey })
      const prev = queryClient.getQueryData<MediaItem[]>(adminMediaQuery().queryKey)
      queryClient.setQueryData<MediaItem[]>(adminMediaQuery().queryKey, (old) =>
        old?.map((item) => (item.key === vars.key ? { ...item, alt: vars.alt } : item)),
      )
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminMediaQuery().queryKey, ctx.prev)
      toast.error('Could not save alt text', errorMessage(err))
    },
    onSuccess: () => {
      toast.success('Alt text saved')
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (key: string) => adminDeleteMedia({ data: { key } }),
    onMutate: async (key) => {
      await queryClient.cancelQueries({ queryKey: adminMediaQuery().queryKey })
      const prev = queryClient.getQueryData<MediaItem[]>(adminMediaQuery().queryKey)
      queryClient.setQueryData<MediaItem[]>(adminMediaQuery().queryKey, (old) =>
        old?.filter((item) => item.key !== key),
      )
      return { prev }
    },
    onError: (err, _key, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminMediaQuery().queryKey, ctx.prev)
      toast.error('Could not delete file', errorMessage(err))
    },
    onSuccess: (_res, key) => {
      toast.success('File deleted')
      setDeleteTarget((current) => (current?.key === key ? null : current))
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  // Close the details panel if the selected file disappears (filtered out or deleted).
  // While a delete is in flight the optimistic removal hides it from the DOM, so keep
  // the selection until the mutation settles (rollback can restore it).
  useEffect(() => {
    if (deleteMutation.isPending) return
    if (selectedKey && !filtered.some((item) => item.key === selectedKey)) {
      setSelectedKey(null)
      setPanelOpen(false)
    }
  }, [filtered, selectedKey, deleteMutation.isPending])

  function confirmDelete() {
    if (!deleteTarget) return
    deleteMutation.mutate(deleteTarget.key)
  }

  const selectTile = useCallback((key: string) => setSelectedKey(key), [])
  const openTile = useCallback((key: string) => {
    setSelectedKey(key)
    setPanelOpen(true)
  }, [])

  function requestDelete(item: MediaItem) {
    if (!isDesktop) setPanelOpen(false)
    setDeleteTarget(item)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (deleteTarget) return
      if (e.key === 'Escape') {
        if (panelOpen) {
          e.preventDefault()
          setPanelOpen(false)
        }
        return
      }
      if (e.key === 'Delete' && panelOpen && selectedItem) {
        const target = e.target
        if (
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return
        }
        e.preventDefault()
        setDeleteTarget(selectedItem)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleteTarget, panelOpen, selectedItem])

  const totalBytes = useMemo(() => items.reduce((sum, item) => sum + item.size, 0), [items])
  const savingAltFor = altMutation.isPending ? altMutation.variables?.key : null

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Media</h1>
          <p className="mt-2 text-sm text-text-2">
            {counts.all} {counts.all === 1 ? 'file' : 'files'}
            {counts.all > 0
              ? ` · ${counts.images} ${counts.images === 1 ? 'image' : 'images'} · ${formatBytes(totalBytes)} stored`
              : ''}
          </p>
        </div>
      </div>

      <UploadZone onFiles={handleFiles} className="mt-6" />

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter media by type">
          {(
            [
              { key: 'all', label: 'All', count: counts.all },
              { key: 'images', label: 'Images', count: counts.images },
              { key: 'other', label: 'Other', count: counts.other },
            ] as const
          ).map((chip) => {
            const active = filter === chip.key
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(chip.key)}
                className={cn(
                  'pressable inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-2 border-line px-3 text-xs font-black shadow-pop-1',
                  active ? 'bg-accent text-ink' : 'bg-surface text-text-2 hover:bg-surface-2 hover:text-text',
                )}
              >
                {chip.label}
                <span className="font-mono text-[10px] font-bold opacity-70">{chip.count}</span>
              </button>
            )
          })}
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto sm:flex-1 sm:flex-nowrap">
          <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by filename…"
              aria-label="Search media by filename"
              className="h-9 pr-8 pl-9"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-text-3 hover:bg-surface-2 hover:text-text"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="w-36 shrink-0 sm:w-40">
            <SelectRoot
              value={sort}
              onValueChange={(value) => setSort((value as SortKey) ?? 'newest')}
              items={SORT_LABELS}
            >
              <SelectTrigger className="h-9" aria-label="Sort media">
                <SelectValue>{(value) => SORT_LABELS[(value as SortKey) ?? 'newest']}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {SORT_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </SelectRoot>
          </div>
        </div>
      </div>

      <div
        className={cn(
          'mt-4',
          isDesktop &&
            panelOpen &&
            selectedItem &&
            'grid grid-cols-[minmax(0,1fr)_19rem] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]',
        )}
      >
        <div className="min-w-0">
          <MediaGrid
            items={filtered}
            pending={pending}
            selectedKey={selectedKey}
            onSelect={selectTile}
            onOpen={openTile}
          />

          {filtered.length === 0 ? (
            items.length === 0 ? (
              pending.length === 0 ? (
                <section className="rounded-lg border-2 border-line bg-surface px-4 py-12 text-center shadow-pop-2">
                  <Sticker name="mascot-building" size={140} className="mx-auto w-28" />
                  <h2 className="mt-3 text-lg font-black">No media yet</h2>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-text-2">
                    Drop files in the zone above or paste a screenshot from your clipboard to add your first upload.
                  </p>
                </section>
              ) : null
            ) : (
              <section className="rounded-lg border-2 border-line bg-surface px-4 py-10 text-center shadow-pop-2">
                <Sticker name="mascot-confused" size={140} className="mx-auto w-28" />
                <h2 className="mt-3 text-base font-black">Nothing matches those filters</h2>
                <p className="mt-1 text-sm text-text-2">Try a different search or file type.</p>
                <Button
                  variant="default"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSearch('')
                    setFilter('all')
                  }}
                >
                  Clear filters
                </Button>
              </section>
            )
          ) : null}

          {filtered.length > 0 && filtered.length !== items.length ? (
            <p className="mt-3 font-mono text-[11px] font-bold text-text-3">
              Showing {filtered.length} of {items.length} files
            </p>
          ) : null}
          {items.length > 0 ? (
            <p className="mt-3 hidden font-mono text-[11px] font-bold text-text-3 sm:block">
              Arrows move selection · Enter opens · Delete removes · Esc closes the panel
            </p>
          ) : null}
        </div>

        {isDesktop && panelOpen && selectedItem ? (
          <aside aria-label="File details" className="sticky top-20">
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b-2 border-line bg-surface-2 px-3 py-2.5">
                <h2 className="truncate text-sm font-black">Details</h2>
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  aria-label="Close details"
                  className="pressable grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-2 border-line bg-surface text-text shadow-pop-1 hover:bg-yellow"
                >
                  <X className="size-4" />
                </button>
              </div>
              <MediaDetails
                key={selectedItem.key}
                item={selectedItem}
                savingAlt={savingAltFor === selectedItem.key}
                onSaveAlt={(alt) => altMutation.mutate({ key: selectedItem.key, alt })}
                onDelete={() => requestDelete(selectedItem)}
              />
            </div>
          </aside>
        ) : null}
      </div>

      {!isDesktop ? (
        <Dialog
          open={panelOpen && !!selectedItem}
          onOpenChange={(open) => {
            if (!open) setPanelOpen(false)
          }}
        >
          {selectedItem ? (
            <DialogContent
              side="right"
              title={selectedItem.filename}
              description="File details"
              ariaLabel="File details"
            >
              <div className="min-h-0 flex-1 overflow-y-auto">
                <MediaDetails
                  key={selectedItem.key}
                  item={selectedItem}
                  savingAlt={savingAltFor === selectedItem.key}
                  onSaveAlt={(alt) => altMutation.mutate({ key: selectedItem.key, alt })}
                  onDelete={() => requestDelete(selectedItem)}
                />
              </div>
            </DialogContent>
          ) : null}
        </Dialog>
      ) : null}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (open) return
          if (deleteMutation.isPending) return
          setDeleteTarget(null)
          if (!isDesktop && selectedKey) setPanelOpen(true)
        }}
        title="Delete this file?"
        description={
          deleteTarget ? (
            <>
              “{deleteTarget.filename}” will be removed from the media library and R2 permanently. Posts or projects
              still using it will show a broken image. This can&rsquo;t be undone.
            </>
          ) : null
        }
        confirmLabel="Delete file"
        danger
        pending={deleteMutation.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

function MediaDetails({
  item,
  savingAlt,
  onSaveAlt,
  onDelete,
}: {
  item: MediaItem
  savingAlt: boolean
  onSaveAlt: (alt: string | null) => void
  onDelete: () => void
}) {
  const toast = useToast()
  const altId = useId()
  const [alt, setAlt] = useState(item.alt ?? '')
  const lastSaved = useRef(item.alt ?? '')

  useEffect(() => {
    const next = item.alt ?? ''
    lastSaved.current = next
    setAlt(next)
  }, [item.alt])

  function commitAlt() {
    const next = alt.trim()
    if (next === lastSaved.current) return
    lastSaved.current = next
    onSaveAlt(next || null)
  }

  async function copy(text: string, title: string, description?: string) {
    try {
      await copyText(text)
      toast.success(title, description)
    } catch (err) {
      toast.error('Could not copy', errorMessage(err))
    }
  }

  const image = isImageType(item.contentType)
  const absoluteUrl = typeof window !== 'undefined' ? new URL(item.url, window.location.origin).href : item.url
  const altForMarkdown = (alt.trim() || item.filename.replace(/\.[^.]+$/, '')).replace(/[[\]]/g, '')

  return (
    <div className="flex flex-col gap-3.5 p-3.5 sm:p-4">
      <div className="overflow-hidden rounded-md border-2 border-line bg-sunken">
        {image ? (
          <img
            src={item.url}
            alt={item.alt ?? ''}
            className="mx-auto max-h-72 w-full object-contain"
            draggable={false}
          />
        ) : (
          <FileTypeTile filename={item.filename} contentType={item.contentType} className="min-h-36" />
        )}
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
        <dt className="font-bold text-text-3">Name</dt>
        <dd className="font-mono font-bold break-all text-text">{item.filename}</dd>
        <dt className="font-bold text-text-3">Size</dt>
        <dd className="font-mono font-bold text-text">{formatBytes(item.size)}</dd>
        {item.width && item.height ? (
          <>
            <dt className="font-bold text-text-3">Dimensions</dt>
            <dd className="font-mono font-bold text-text">
              {item.width} × {item.height}
            </dd>
          </>
        ) : null}
        <dt className="font-bold text-text-3">Type</dt>
        <dd className="font-mono font-bold break-all text-text">{item.contentType}</dd>
        <dt className="font-bold text-text-3">Added</dt>
        <dd className="font-mono font-bold text-text" title={new Date(item.createdAt).toLocaleString()}>
          {formatDate(item.createdAt)}
        </dd>
      </dl>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={altId} className="text-xs font-black text-text-2">
            Alt text
          </label>
          {savingAlt ? (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-text-3">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              saving…
            </span>
          ) : (
            <span className="font-mono text-[10px] font-bold text-text-3">saves on blur</span>
          )}
        </div>
        <Input
          id={altId}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={commitAlt}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
          maxLength={500}
          placeholder="Describe the image for screen readers"
          aria-label="Alt text"
          className="h-9 text-xs"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="default"
          size="md"
          className="h-10 w-full px-2 text-xs"
          onClick={() => void copy(absoluteUrl, 'URL copied', item.filename)}
        >
          <Copy />
          Copy URL
        </Button>
        <Button
          type="button"
          variant="default"
          size="md"
          className="h-10 w-full px-2 text-xs"
          onClick={() => void copy(`![${altForMarkdown}](${absoluteUrl})`, 'Markdown copied', item.filename)}
        >
          <FileText />
          Copy markdown
        </Button>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: 'default', size: 'md', className: 'h-10 w-full px-2 text-xs' })}
        >
          <ExternalLink />
          Open
        </a>
        <Button type="button" variant="danger" size="md" className="h-10 w-full px-2 text-xs" onClick={onDelete}>
          <Trash2 />
          Delete
        </Button>
      </div>
    </div>
  )
}
