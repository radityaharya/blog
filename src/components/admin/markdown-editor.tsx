import { useQueryClient } from '@tanstack/react-query'
import type { EditorView } from '@codemirror/view'
import {
  Bold,
  Code,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  Blocks,
  PenLine,
  Quote,
  SquareCode,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { adminRenderMarkdown } from '#/server/fns/posts'
import { adminUploadMedia } from '#/server/fns/site'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '#/components/ui/dialog'
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLabel, MenuTrigger } from '#/components/ui/menu'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { qk } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { BLOCKS, blockDef, topLevelBlocks, valuesFromNode, type BlockDef, type BlockValues } from '#/lib/blocks'
import { BlockDialog } from './block-dialog'
import { MediaPickerDialog } from './media-picker'
import {
  insertMarkdownLink,
  insertText,
  replaceText,
  setHeading,
  toggleCodeBlock,
  toggleLinePrefix,
  wrapSelection,
} from './markdown-commands'
import { countWords, errorMessage } from './utils'

type Mode = 'write' | 'split' | 'preview'
type EditorComponent = ComponentType<import('./codemirror-editor').CodeMirrorEditorProps>

export interface MarkdownEditorProps {
  /** Markdown source (controlled). */
  value: string
  /** Called on every edit, toolbar action, upload insertion or drop. */
  onChange: (value: string) => void
  placeholder?: string
  /** Minimum height of the editing surface, e.g. "420px". */
  minHeight?: string
  /** Extra content shown on the right side of the bottom status bar. */
  footerExtra?: ReactNode
  /** Extra classes for the outer framed panel. */
  className?: string
}

function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent text-text-2 transition-colors hover:border-border hover:bg-surface hover:text-text hover: active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4"
    >
      {children}
    </button>
  )
}

function ModeButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean
  onClick: () => void
  label: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn( 'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm border px-2 text-xs font-semibold transition-colors [&_svg]:size-3.5',
        active
          ? 'border-border bg-muted text-foreground '
          : 'border-transparent text-text-2 hover:bg-surface hover:text-text',
      )}
    >
      {children}
      <span className="hidden sm:inline">{label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </button>
  )
}

/**
 * Markdown editor used by posts, pages and settings: CodeMirror 6 (lazy),
 * formatting toolbar, Write/Split/Preview with server-rendered HTML that
 * matches the public article, drag/drop/paste image upload, and media library
 * insertion.
 */
export function MarkdownEditor({
  value,
  onChange,
  placeholder = 'Write your post in markdown…',
  minHeight = '420px',
  footerExtra,
  className,
}: MarkdownEditorProps) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [mounted, setMounted] = useState(false)
  const [Editor, setEditor] = useState<EditorComponent | null>(null)
  const [editorError, setEditorError] = useState(false)
  const [editorAttempt, setEditorAttempt] = useState(0)
  const autoRetriesRef = useRef(0)
  const [mode, setMode] = useState<Mode>('split')
  const [viewReady, setViewReady] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkText, setLinkText] = useState('')
  const [mediaOpen, setMediaOpen] = useState(false)
  const [preview, setPreview] = useState<{ html: string; body: string }>({ html: '', body: '' })
  const [rendering, setRendering] = useState(false)
  const [blockEdit, setBlockEdit] = useState<{
    def: BlockDef
    values: BlockValues
    /** Source range being replaced, or null when inserting at the cursor. */
    range: { from: number; to: number } | null
  } | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const linkRangeRef = useRef({ from: 0, to: 0 })
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const renderSeqRef = useRef(0)

  useEffect(() => {
    setMounted(true)
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setMode((m) => (m === 'split' ? 'write' : m))
    }
  }, [])

  // Load CodeMirror on the client only (lazy dynamic import). If the chunk
  // fetch fails (dev re-optimization, flaky network) keep the textarea and
  // offer a retry instead of leaving an empty Suspense boundary.
  useEffect(() => {
    if (!mounted) return
    let cancelled = false
    setEditorError(false)
    import('./codemirror-editor')
      .then((mod) => {
        if (cancelled) return
        autoRetriesRef.current = 0
        setEditorError(false)
        setEditor(() => mod.default)
      })
      .catch(() => {
        if (cancelled) return
        setEditorError(true)
        // Transient dev re-optimization / network hiccup: retry twice quietly.
        if (autoRetriesRef.current < 2) {
          autoRetriesRef.current += 1
          window.setTimeout(() => setEditorAttempt((n) => n + 1), 900 * autoRetriesRef.current)
        }
      })
    return () => {
      cancelled = true
    }
  }, [mounted, editorAttempt])

  // Preview: first render runs immediately; later edits debounce 300ms and
  // keep the previous HTML visible while the new render is in flight.
  useEffect(() => {
    if (!mounted || mode === 'write') return
    if (!value.trim()) {
      renderSeqRef.current += 1
      setPreview({ html: '', body: value })
      setRendering(false)
      return
    }
    if (value === preview.body && preview.html) return
    const seq = ++renderSeqRef.current
    const delay = preview.body === '' ? 0 : 300
    setRendering(true)
    const timer = window.setTimeout(() => {
      adminRenderMarkdown({ data: { body: value, editor: true } })
        .then((res) => {
          if (renderSeqRef.current !== seq) return
          setPreview({ html: res.html, body: value })
          setRendering(false)
        })
        .catch(() => {
          if (renderSeqRef.current === seq) setRendering(false)
        })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [value, mode, mounted, preview.body, preview.html])

  const previewHtml = preview.html

  async function uploadFiles(files: File[]): Promise<{ url: string; alt: string }[]> {
    const out: { url: string; alt: string }[] = []
    for (const file of files) {
      try {
        let width: number | null = null
        let height: number | null = null
        if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
          try {
            const bitmap = await createImageBitmap(file)
            width = bitmap.width
            height = bitmap.height
            bitmap.close()
          } catch {
            // dimension probing is best-effort
          }
        }
        const fd = new FormData()
        fd.append('file', file)
        if (width) fd.append('width', String(width))
        if (height) fd.append('height', String(height))
        const item = await adminUploadMedia({ data: fd })
        out.push({ url: item.url, alt: item.alt || file.name.replace(/\.[^.]+$/, '') })
      } catch (err) {
        toast.error('Upload failed', errorMessage(err))
        throw err
      }
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...qk.admin, 'media'] }),
      queryClient.invalidateQueries({ queryKey: [...qk.admin, 'dashboard'] }),
    ])
    return out
  }

  function openLinkDialog() {
    const view = viewRef.current
    if (!view) return
    const { from, to } = view.state.selection.main
    linkRangeRef.current = { from, to }
    const selected = view.state.sliceDoc(from, to)
    const urlMatch = selected.match(/^https?:\/\/\S+$/)
    setLinkText(urlMatch ? '' : selected)
    setLinkUrl(urlMatch ? selected : '')
    setLinkOpen(true)
  }

  function submitLink(e: React.FormEvent) {
    e.preventDefault()
    const url = linkUrl.trim()
    if (!url) return
    const view = viewRef.current
    if (view) {
      insertMarkdownLink(view, linkRangeRef.current, linkText, url)
    } else {
      onChange(`${value}[${linkText.trim() || url}](${url})`)
    }
    setLinkOpen(false)
  }

  function insertMediaItem(item: { url: string; alt: string | null; filename: string }) {
    const alt = item.alt || item.filename.replace(/\.[^.]+$/, '')
    const md = `\n![${alt}](${item.url})\n`
    const view = viewRef.current
    if (view) insertText(view, md)
    else onChange(value + md)
  }

  async function handleToolbarUpload(files: File[]) {
    if (!files.length) return
    for (const file of files) {
      const marker = `![uploading ${file.name}…]()`
      const view = viewRef.current
      if (view) insertText(view, marker)
      else onChange(value + marker)
      try {
        const [res] = await uploadFiles([file])
        if (res) {
          if (view) replaceText(view, marker, `![${res.alt}](${res.url})`)
          else onChange(value)
        } else if (view) {
          replaceText(view, marker, '')
        }
      } catch {
        if (view) replaceText(view, marker, '')
      }
    }
  }

  function startInsert(def: BlockDef) {
    setBlockEdit({ def, values: def.sample, range: null })
  }

  function startEdit(index: number) {
    const node = topLevelBlocks(value)[index]
    const def = node && blockDef(node.name)
    if (node && def) setBlockEdit({ def, values: valuesFromNode(def, node), range: { from: node.from, to: node.to } })
  }

  function applyBlock(source: string) {
    const edit = blockEdit
    if (!edit) return
    if (edit.range) {
      onChange(value.slice(0, edit.range.from) + source + value.slice(edit.range.to))
    } else {
      const view = viewRef.current
      const text = `\n\n${source}\n\n`
      if (view) insertText(view, text)
      else onChange(value + text)
    }
    setBlockEdit(null)
  }

  function removeBlock() {
    const range = blockEdit?.range
    if (range) onChange((value.slice(0, range.from) + value.slice(range.to)).replace(/\n{3,}/g, '\n\n'))
    setBlockEdit(null)
  }

  function onPreviewClick(e: React.MouseEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-block-index]')
    if (el) startEdit(Number(el.dataset.blockIndex))
  }

  const words = countWords(value)
  const minutes = words ? Math.max(1, Math.round(words / 220)) : 0
  const editing = mode !== 'preview'
  const formatDisabled = !viewReady || !editing

  return (
    <div
      className={cn( 'flex flex-col overflow-hidden rounded-lg border border-border bg-surface ',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 border-b border-border bg-surface-2 px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Formatting">
          <ToolButton label="Bold (⌘B)" disabled={formatDisabled} onClick={() => viewRef.current && wrapSelection(viewRef.current, '**', '**', 'bold text')}>
            <Bold />
          </ToolButton>
          <ToolButton label="Italic (⌘I)" disabled={formatDisabled} onClick={() => viewRef.current && wrapSelection(viewRef.current, '_', '_', 'italic text')}>
            <Italic />
          </ToolButton>
          <ToolButton label="Link (⌘K)" disabled={formatDisabled} onClick={openLinkDialog}>
            <Link2 />
          </ToolButton>
          <span className="mx-1 h-5 w-0.5 shrink-0 bg-border" aria-hidden="true" />
          <ToolButton label="Heading" disabled={formatDisabled} onClick={() => viewRef.current && setHeading(viewRef.current)}>
            <Heading2 />
          </ToolButton>
          <ToolButton label="Inline code" disabled={formatDisabled} onClick={() => viewRef.current && wrapSelection(viewRef.current, '`', '`', 'code')}>
            <Code />
          </ToolButton>
          <ToolButton label="Code block" disabled={formatDisabled} onClick={() => viewRef.current && toggleCodeBlock(viewRef.current)}>
            <SquareCode />
          </ToolButton>
          <ToolButton label="Quote" disabled={formatDisabled} onClick={() => viewRef.current && toggleLinePrefix(viewRef.current, '> ')}>
            <Quote />
          </ToolButton>
          <ToolButton label="Bulleted list" disabled={formatDisabled} onClick={() => viewRef.current && toggleLinePrefix(viewRef.current, '- ')}>
            <List />
          </ToolButton>
          <span className="mx-1 h-5 w-0.5 shrink-0 bg-border" aria-hidden="true" />
          <Menu>
            <MenuTrigger
              disabled={!editing}
              aria-label="Insert a block"
              title="Insert a block"
              className="h-8 w-auto gap-1.5 px-2 text-xs font-semibold"
            >
              <Blocks className="size-4" />
              <span className="hidden sm:inline">Insert</span>
            </MenuTrigger>
            <MenuContent align="start" className="max-h-[70dvh] w-72 overflow-y-auto">
              {(['Content', 'Layout', 'Live'] as const).map((group) => (
                <MenuGroup key={group}>
                  <MenuLabel>{group === 'Live' ? 'Live data' : group}</MenuLabel>
                  {BLOCKS.filter((b) => b.group === group).map((b) => (
                    <MenuItem key={b.name} onClick={() => startInsert(b)} className="h-auto flex-col items-start gap-0 py-1.5">
                      <span className="font-semibold">{b.label}</span>
                      <span className="text-xs text-muted-foreground">{b.description}</span>
                    </MenuItem>
                  ))}
                </MenuGroup>
              ))}
            </MenuContent>
          </Menu>
          <span className="mx-1 h-5 w-0.5 shrink-0 bg-border" aria-hidden="true" />
          <ToolButton label="Insert from media library" disabled={!editing} onClick={() => setMediaOpen(true)}>
            <ImagePlus />
          </ToolButton>
          <ToolButton
            label="Upload image"
            disabled={formatDisabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload />
          </ToolButton>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              void handleToolbarUpload(files)
            }}
          />
        </div>
        <div
          className="ml-auto inline-flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5 "
          role="group"
          aria-label="Editor layout"
        >
          <ModeButton active={mode === 'write'} onClick={() => setMode('write')} label="Write">
            <PenLine />
          </ModeButton>
          <ModeButton active={mode === 'split'} onClick={() => setMode('split')} label="Split">
            <Columns2 />
          </ModeButton>
          <ModeButton active={mode === 'preview'} onClick={() => setMode('preview')} label="Preview">
            <Eye />
          </ModeButton>
        </div>
      </div>

      <div className={cn('flex min-w-0 flex-col', mode === 'split' && 'lg:flex-row')}>
        {editing ? (
          <div
            className={cn( 'min-w-0 flex-1 bg-surface focus-within:outline-3 focus-within:-outline-offset-2 focus-within:outline-ring',
              mode === 'split' && 'max-h-[60dvh] overflow-y-auto border-b border-border lg:max-h-[72dvh] lg:overflow-y-auto lg:border-b-0',
            )}
          >
            {mounted && Editor ? (
              <Editor
                value={value}
                onChange={onChange}
                onViewReady={(view) => {
                  viewRef.current = view
                  setViewReady(!!view)
                }}
                uploadFiles={uploadFiles}
                onRequestLink={openLinkDialog}
                placeholder={placeholder}
                minHeight={minHeight}
              />
            ) : mounted && editorError ? (
              <div
                className="flex flex-col items-center justify-center gap-3 px-4 py-8 text-center"
                style={{ minHeight }}
              >
                <p className="text-sm font-semibold text-text">The rich editor didn&rsquo;t load</p>
                <p className="max-w-xs text-xs text-text-2">
                  You can keep writing in the plain markdown box, or try loading the editor again.
                </p>
                <Button size="sm" variant="default" onClick={() => setEditorAttempt((n) => n + 1)}>
                  Retry editor
                </Button>
              </div>
            ) : null}
            {(!mounted || !Editor) ? (
              <textarea
                aria-label="Markdown content"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                style={{ minHeight }}
                className={cn( 'w-full resize-y bg-transparent p-4 font-mono text-sm text-text outline-none placeholder:text-text-3',
                  mounted && editorError && 'hidden',
                )}
              />
            ) : null}
          </div>
        ) : null}

        {mode !== 'write' ? (
          <div
            className={cn( 'relative min-w-0 flex-1 overflow-y-auto bg-bg',
              editing && 'max-h-[60dvh] border-t border-border lg:max-h-[72dvh] lg:border-t-0 lg:border-l',
              !editing && 'max-h-[72dvh]',
            )}
          >
            {rendering ? (
              <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-text-2 ">
                Rendering…
              </span>
            ) : null}
            {previewHtml ? (
              <article
                className="prose prose-rh px-5 py-6 sm:px-8"
                onClick={onPreviewClick}
                // Server-rendered, sanitized markdown (same pipeline as the public article).
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <div className="flex h-full min-h-48 flex-col items-center justify-center gap-1 px-6 py-10 text-center">
                <p className="font-semibold text-text-2">Nothing to preview yet</p>
                <p className="text-sm text-text-3">Start writing and the rendered article shows up here.</p>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border bg-surface-2 px-3 py-2 font-mono text-[11px] font-semibold text-text-2">
        <span>
          {words} {words === 1 ? 'word' : 'words'} · {minutes} min read
        </span>
        <span className="flex flex-wrap items-center gap-3">{footerExtra}</span>
      </div>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent size="sm" title="Insert link" description="Add a link to the selected text.">
          <form onSubmit={submitLink}>
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-text-2">
                URL
                <Input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  autoFocus
                  required
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-text-2">
                Text
                <Input
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="Link text (defaults to the URL)"
                />
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="default" onClick={() => setLinkOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!linkUrl.trim()}>
                Insert link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <BlockDialog
        def={blockEdit?.def ?? null}
        initial={blockEdit?.values ?? null}
        mode={blockEdit?.range ? 'edit' : 'insert'}
        onOpenChange={(open) => !open && setBlockEdit(null)}
        onSubmit={applyBlock}
        onDelete={blockEdit?.range ? removeBlock : undefined}
      />

      <MediaPickerDialog
        open={mediaOpen}
        onOpenChange={setMediaOpen}
        title="Insert image"
        onSelect={(item) => insertMediaItem(item)}
      />
    </div>
  )
}

export default MarkdownEditor
