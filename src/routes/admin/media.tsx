import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import {
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { useToast } from '#/components/ui/toast'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { AdminPage, EmptyState, FilterChips, FormField, PageHeader, SearchField, Section } from '#/components/admin/kit'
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
    <AdminPage>
      <PageHeader
        title="Media"
        description={items.length ? `${counts.all} ${counts.all === 1 ? 'file' : 'files'}, ${formatBytes(totalBytes)} in total.` : 'Images and files for your posts, pages and projects.'}
      />

      <UploadZone onFiles={handleFiles} className="mt-6" />

      {items.length ? (
        <div className="mt-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
          <FilterChips
            label="File type"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'images', label: 'Images', count: counts.images },
              { value: 'other', label: 'Other', count: counts.other },
            ]}
          />
          <div className="flex min-w-0 gap-2">
            <SearchField value={search} onChange={setSearch} label="Search files by name" placeholder="Search by name" className="flex-1 md:w-60" />
            <div className="w-36 shrink-0">
              <SelectRoot value={sort} onValueChange={(value) => setSort((value as SortKey) ?? 'newest')} items={SORT_LABELS}>
                <SelectTrigger className="h-9" aria-label="Sort files">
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
      ) : null}

      <div
        className={cn('mt-4',
          isDesktop &&
            panelOpen &&
            selectedItem && 'grid grid-cols-[minmax(0,1fr)_19rem] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]',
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

          {filtered.length === 0 && pending.length === 0 ? (
            items.length === 0 ? (
              <Section flush>
                <EmptyState icon={ImageIcon} title="No files yet">
                  Upload one above, or paste a screenshot anywhere on this page.
                </EmptyState>
              </Section>
            ) : (
              <Section flush>
                <EmptyState
                  title="No files match"
                  action={
                    <Button
                      onClick={() => {
                        setSearch('')
                        setFilter('all')
                      }}
                    >
                      Show all files
                    </Button>
                  }
                />
              </Section>
            )
          ) : null}

          {items.length > 0 ? (
            <p className="mt-4 text-[13px] text-muted-foreground touch:hidden">Arrow keys move, Enter opens, Delete removes the open file.</p>
          ) : null}
        </div>

        {isDesktop && panelOpen && selectedItem ? (
          <aside aria-label="File details" className="sticky top-20">
            <Section
              title="Details"
              flush
              action={
                <Button variant="ghost" size="icon" onClick={() => setPanelOpen(false)} aria-label="Close details" className="-mr-2">
                  <X />
                </Button>
              }
            >
              <MediaDetails
                key={selectedItem.key}
                item={selectedItem}
                savingAlt={savingAltFor === selectedItem.key}
                onSaveAlt={(alt) => altMutation.mutate({ key: selectedItem.key, alt })}
                onDelete={() => requestDelete(selectedItem)}
              />
            </Section>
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
              “{deleteTarget.filename}” is deleted for good. Posts, pages or projects that still use it will show a broken
              image.
            </>
          ) : null
        }
        confirmLabel="Delete file"
        danger
        pending={deleteMutation.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </AdminPage>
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
    <div className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="overflow-hidden rounded-xl bg-muted">
        {image ? (
          <img src={item.url} alt={item.alt ?? ''} className="mx-auto max-h-72 w-full object-contain" draggable={false} />
        ) : (
          <FileTypeTile filename={item.filename} contentType={item.contentType} className="min-h-36" />
        )}
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[13px] [&_dt]:text-muted-foreground">
        <dt>Name</dt>
        <dd className="break-all">{item.filename}</dd>
        <dt>Size</dt>
        <dd>
          {formatBytes(item.size)}
          {item.width && item.height ? `, ${item.width} × ${item.height}` : ''}
        </dd>
        <dt>Type</dt>
        <dd className="break-all">{item.contentType}</dd>
        <dt>Added</dt>
        <dd>{formatDate(item.createdAt)}</dd>
      </dl>

      <FormField label="Alt text" htmlFor={altId} hint={savingAlt ? 'Saving…' : 'Read aloud by screen readers. Saves when you leave the field.'}>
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
          placeholder="What the image shows"
        />
      </FormField>

      <div className="grid grid-cols-2 gap-2">
        <Button className="w-full" onClick={() => void copy(absoluteUrl, 'URL copied', item.filename)}>
          <Copy />
          Copy URL
        </Button>
        <Button className="w-full" onClick={() => void copy(`![${altForMarkdown}](${absoluteUrl})`, 'Markdown copied', item.filename)}>
          <FileText />
          Markdown
        </Button>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: 'w-full' })}>
          <ExternalLink />
          Open
        </a>
        <Button className="w-full text-destructive-text" onClick={onDelete}>
          <Trash2 />
          Delete
        </Button>
      </div>
    </div>
  )
}
