import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CornerDownLeft,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderGit2,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Plug,
  Settings,
  SunMoon,
  type LucideIcon,
  Users,
  Mail,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { logout } from '#/server/auth'
import { adminPagesQuery, adminPostsQuery, authQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'

interface PaletteItem {
  id: string
  label: string
  hint?: string
  group: string
  icon: LucideIcon
  keywords?: string
  run: () => void
}

function applyTheme(next: 'light' | 'dark') {
  localStorage.setItem('theme', next)
  const el = document.documentElement
  const run = () => {
    el.dataset.theme = next
    el.dataset.themeMode = next
  }
  if (typeof document.startViewTransition === 'function') document.startViewTransition(run)
  else run()
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const { data: posts = [] } = useQuery({ ...adminPostsQuery(), enabled: open })
  const { data: pages = [] } = useQuery({ ...adminPagesQuery(), enabled: open })

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
    }
  }, [open])

  const go = (fn: () => void) => () => {
    onOpenChange(false)
    fn()
  }

  const items = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        label: 'Dashboard',
        group: 'Go to',
        icon: LayoutDashboard,
        keywords: 'home stats overview',
        run: go(() => router.history.push('/admin')),
      },
      {
        id: 'nav-posts',
        label: 'Posts',
        group: 'Go to',
        icon: FileText,
        keywords: 'blog articles',
        run: go(() => router.history.push('/admin/posts')),
      },
      {
        id: 'nav-pages',
        label: 'Pages',
        group: 'Go to',
        icon: BookOpen,
        keywords: 'about contact now',
        run: go(() => router.history.push('/admin/pages')),
      },
      {
        id: 'nav-projects',
        label: 'Projects',
        group: 'Go to',
        icon: FolderGit2,
        keywords: 'github portfolio',
        run: go(() => router.history.push('/admin/projects')),
      },
      {
        id: 'nav-media',
        label: 'Media library',
        group: 'Go to',
        icon: ImageIcon,
        keywords: 'images uploads files',
        run: go(() => router.history.push('/admin/media')),
      },
      {
        id: 'nav-inbox',
        label: 'Form replies',
        group: 'Go to',
        icon: Inbox,
        keywords: 'forms replies messages contact waitlist',
        run: go(() => router.history.push('/admin/inbox')),
      },
      {
        id: 'nav-mail',
        label: 'Mail',
        group: 'Go to',
        icon: Mail,
        keywords: 'email compose inbox outreach send reply',
        run: go(() => router.history.push('/admin/mail')),
      },
      {
        id: 'nav-visitors',
        label: 'Visitors',
        group: 'Go to',
        icon: Users,
        keywords: 'traffic analytics tracking ip location views',
        run: go(() => router.history.push('/admin/visitors')),
      },
      {
        id: 'nav-mcp',
        label: 'MCP',
        group: 'Go to',
        icon: Plug,
        keywords: 'oauth clients ai connect cors origins',
        run: go(() => router.history.push('/admin/mcp')),
      },
      {
        id: 'nav-settings',
        label: 'Settings',
        group: 'Go to',
        icon: Settings,
        keywords: 'site hero socials now',
        run: go(() => router.history.push('/admin/settings')),
      },
    ]
    const create: PaletteItem[] = [
      {
        id: 'new-post',
        label: 'New post',
        hint: 'N',
        group: 'Create',
        icon: FilePlus2,
        keywords: 'write draft article',
        run: go(() => router.history.push('/admin/posts/new')),
      },
      {
        id: 'new-page',
        label: 'New page',
        group: 'Create',
        icon: Plus,
        keywords: 'about contact',
        run: go(() => router.history.push('/admin/pages/new')),
      },
    ]
    const postItems: PaletteItem[] = posts.map((p) => ({
      id: `post-${p.id}`,
      label: p.title,
      hint: p.status === 'published' ? `/blog/${p.slug}` : 'Draft',
      group: 'Posts',
      icon: FileText,
      keywords: `${p.slug} ${p.tags.map((t) => t.name).join(' ')}`,
      run: go(() => router.history.push(`/admin/posts/${p.id}`)),
    }))
    const pageItems: PaletteItem[] = pages.map((p) => ({
      id: `page-${p.slug}`,
      label: p.title,
      hint: `/${p.slug}`,
      group: 'Pages',
      icon: BookOpen,
      keywords: p.slug,
      run: go(() => router.history.push(`/admin/pages/${p.slug}`)),
    }))
    const actions: PaletteItem[] = [
      {
        id: 'toggle-theme',
        label: 'Toggle light / dark theme',
        group: 'Actions',
        icon: SunMoon,
        keywords: 'dark mode appearance',
        run: go(() => {
          const dark = document.documentElement.dataset.theme === 'dark'
          applyTheme(dark ? 'light' : 'dark')
        }),
      },
      {
        id: 'view-site',
        label: 'View site',
        group: 'Actions',
        icon: ExternalLink,
        keywords: 'public home',
        run: go(() => window.open('/', '_blank', 'noopener')),
      },
      {
        id: 'logout',
        label: 'Log out',
        group: 'Actions',
        icon: LogOut,
        keywords: 'sign out exit',
        run: go(async () => {
          await logout()
          queryClient.setQueryData(authQuery().queryKey, (prev) => ({ configured: true, github: false, ...prev, authenticated: false }))
          await queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
          router.history.replace('/admin/login')
        }),
      },
    ]
    return [...create, ...nav, ...postItems, ...pageItems, ...actions]
  }, [posts, pages, router, onOpenChange, queryClient])

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!tokens.length) return items
    return items.filter((item) => {
      const hay = `${item.label} ${item.hint ?? ''} ${item.keywords ?? ''} ${item.group}`.toLowerCase()
      return tokens.every((t) => hay.includes(t))
    })
  }, [items, query])

  const flat = filtered
  const activeSafe = flat.length ? Math.min(active, flat.length - 1) : 0

  useEffect(() => {
    if (!open) return
    const el = document.getElementById(`palette-item-${activeSafe}`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeSafe, open])

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (flat.length) setActive((activeSafe + 1) % flat.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (flat.length) setActive((activeSafe - 1 + flat.length) % flat.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      flat[activeSafe]?.run()
    }
  }

  let lastGroup = ''

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-[110] bg-ink/50 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/70" />
        <BaseDialog.Popup className="fixed top-[10dvh] left-1/2 z-[115] flex max-h-[76dvh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-border bg-surface text-text  outline-hidden transition-[opacity,scale] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
          <BaseDialog.Title className="sr-only">Command palette</BaseDialog.Title>
          <BaseDialog.Close className="sr-only">Close command palette</BaseDialog.Close>
          <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-3 py-2.5">
            <Search className="size-4 shrink-0 text-text-2" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={handleKeyDown}
              placeholder="Jump to a post, page or action…"
              aria-label="Search commands"
              className="h-8 min-w-0 flex-1 bg-transparent text-sm font-semibold text-text outline-none placeholder:font-medium placeholder:text-text-3"
              autoFocus
            />
            <kbd className="hidden rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-3 sm:inline">
              Esc
            </kbd>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Commands">
            {flat.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm font-semibold text-text-2">
                No matches for “{query.trim()}”
              </p>
            ) : (
              flat.map((item, index) => {
                const showGroup = item.group !== lastGroup
                lastGroup = item.group
                const isActive = index === activeSafe
                const Icon = item.icon
                return (
                  <div key={item.id}>
                    {showGroup ? (
                      <p className="px-2.5 pt-2.5 pb-1 text-xs font-semibold text-text-3">{item.group}</p>
                    ) : null}
                    <button
                      id={`palette-item-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => item.run()}
                      className={cn( 'flex w-full cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-2 text-left text-sm font-semibold',
                        isActive
                          ? 'border-border bg-muted text-text '
                          : 'border-transparent text-text hover:bg-surface-2',
                      )}
                    >
                      <Icon className="size-4 shrink-0 text-text-2" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.hint ? (
                        <span className="hidden max-w-40 truncate font-mono text-[11px] font-medium text-text-3 sm:inline">
                          {item.hint}
                        </span>
                      ) : null}
                    </button>
                  </div>
                )
              })
            )}
          </div>
          <div className="flex items-center gap-4 border-t border-border bg-surface-2 px-3 py-2 font-mono text-[11px] font-semibold text-text-3">
            <span className="inline-flex items-center gap-1">
              <ArrowUp className="size-3" />
              <ArrowDown className="size-3" /> move
            </span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="size-3" /> open
            </span>
            <span className="ml-auto hidden sm:inline">⌘K to toggle</span>
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}

export default CommandPalette
