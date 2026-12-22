import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import {
  BookOpen,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderGit2,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Plug,
  PanelLeft,
  Plus,
  Search,
  Settings,
  UserRound,
  X,
  type LucideIcon,
  Users,
  Mail,
  MessageSquare,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { logout } from '#/server/auth'
import { ThemeToggle } from '#/components/theme-toggle'
import { Button, buttonVariants } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '#/components/ui/menu'
import { AppToastProvider } from '#/components/ui/toast'
import { adminInboxQuery, adminMailCountsQuery, authQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { CommandPalette } from './command-palette'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  exact?: boolean
  badge?: 'mail' | 'replies'
}

const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true }] },
  {
    label: 'Content',
    items: [
      { to: '/admin/posts', label: 'Posts', icon: FileText },
      { to: '/admin/pages', label: 'Pages', icon: BookOpen },
      { to: '/admin/projects', label: 'Projects', icon: FolderGit2 },
      { to: '/admin/media', label: 'Media', icon: ImageIcon },
      { to: '/admin/about', label: 'About', icon: UserRound },
    ],
  },
  {
    label: 'Inbox',
    items: [
      { to: '/admin/mail', label: 'Mail', icon: Mail, badge: 'mail' },
      { to: '/admin/inbox', label: 'Form replies', icon: MessageSquare, badge: 'replies' },
    ],
  },
  {
    label: 'Site',
    items: [
      { to: '/admin/visitors', label: 'Visitors', icon: Users },
      { to: '/admin/mcp', label: 'MCP', icon: Plug },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
]

const SECTION: Record<string, string> = Object.fromEntries(NAV.flatMap((g) => g.items).map((i) => [i.to, i.label]))

/** Where you are: the section, plus the open post or page when there is one. */
function useCrumbs(pathname: string): { label: string; href?: string }[] {
  const [section, child] = pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  if (!section) return [{ label: 'Dashboard' }]
  const href = `/admin/${section}`
  const crumb = { label: SECTION[href] ?? section }
  if (!child) return [crumb]
  const noun = section.replace(/s$/, '')
  return [{ ...crumb, href }, { label: child === 'new' ? `New ${noun}` : `Edit ${noun}` }]
}

/** Unread mail and new form replies, from the same queries those pages use. */
function useUnread() {
  const { data: counts } = useQuery({ ...adminMailCountsQuery(), staleTime: 60_000, refetchInterval: 120_000 })
  const { data: replies } = useQuery({ ...adminInboxQuery(), staleTime: 60_000 })
  return { mail: counts?.unread.inbox ?? 0, replies: replies?.filter((r) => !r.read).length ?? 0 }
}

/** `rail` = desktop sidebar, which can collapse to icons via <html data-sidebar="collapsed"> (CSS only, no hydration jump). */
function SidebarBody({
  rail,
  unread,
  onNavigate,
  onLogout,
}: {
  rail: boolean
  unread: { mail: number; replies: number }
  onNavigate?: () => void
  onLogout: () => void
}) {
  const row = cn(
    'group/nav relative flex h-9 touch:h-11 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground no-underline transition-colors hover:bg-muted hover:text-foreground',
    rail && 'sb-collapsed:justify-center sb-collapsed:px-0',
  )
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn('flex h-14 shrink-0 items-center px-4', rail && 'sb-collapsed:justify-center sb-collapsed:px-2')}>
        <Link to="/admin" onClick={onNavigate} className="flex min-w-0 touch:min-h-11 items-center gap-2.5 no-underline" aria-label="Admin dashboard">
          <img src="/brand/mark-lime.svg" alt="" width={28} height={28} className="size-7 shrink-0" />
          <span className={cn('type-sub truncate text-base', rail && 'sb-collapsed:hidden')}>Admin</span>
        </Link>
      </div>

      <nav aria-label="Admin" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 py-2">
        {NAV.map((group) => (
          <div key={group.label ?? 'home'} className="flex flex-col gap-0.5">
            {group.label ? (
              <p className={cn('px-2.5 pb-1 text-xs text-muted-foreground', rail && 'sb-collapsed:mx-auto sb-collapsed:mb-1 sb-collapsed:h-px sb-collapsed:w-6 sb-collapsed:overflow-hidden sb-collapsed:bg-border sb-collapsed:p-0 sb-collapsed:text-transparent')}>
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => {
              const Icon = item.icon
              const n = item.badge ? unread[item.badge] : 0
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  activeOptions={{ exact: !!item.exact }}
                  onClick={onNavigate}
                  title={rail ? item.label : undefined}
                  className={cn(row, 'data-[status=active]:bg-muted data-[status=active]:font-semibold data-[status=active]:text-foreground')}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className={cn('truncate', rail && 'sb-collapsed:sr-only')}>{item.label}</span>
                  {n ? (
                    <span
                      className={cn(
                        'ml-auto min-w-5 rounded-full bg-brand px-1.5 text-center font-mono text-xs leading-5 font-semibold text-brand-foreground',
                        rail && 'sb-collapsed:absolute sb-collapsed:top-1 sb-collapsed:right-1.5 sb-collapsed:size-2 sb-collapsed:min-w-0 sb-collapsed:overflow-hidden sb-collapsed:p-0 sb-collapsed:text-transparent',
                      )}
                    >
                      {n > 99 ? '99+' : n}
                      <span className="sr-only"> {item.badge === 'mail' ? 'unread' : 'new'}</span>
                    </span>
                  ) : null}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="flex shrink-0 flex-col gap-0.5 border-t border-border p-2">
        <a href="/" target="_blank" rel="noopener noreferrer" title={rail ? 'View site' : undefined} className={row}>
          <ExternalLink className="size-4 shrink-0" aria-hidden />
          <span className={cn(rail && 'sb-collapsed:sr-only')}>View site</span>
        </a>
        <button type="button" onClick={onLogout} title={rail ? 'Log out' : undefined} className={cn(row, 'cursor-pointer text-left')}>
          <LogOut className="size-4 shrink-0" aria-hidden />
          <span className={cn(rail && 'sb-collapsed:sr-only')}>Log out</span>
        </button>
      </div>
    </div>
  )
}

export function AdminShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const toggleCollapsed = useCallback(() => {
    const root = document.documentElement
    const next = root.dataset.sidebar !== 'collapsed'
    if (next) root.dataset.sidebar = 'collapsed'
    else delete root.dataset.sidebar
    try {
      localStorage.setItem('admin-sidebar-collapsed', next ? '1' : '0')
    } catch {
      // ignore storage failures
    }
  }, [])

  const handleLogout = useCallback(async () => {
    try {
      await logout()
    } finally {
      queryClient.setQueryData(authQuery().queryKey, (prev) => ({ configured: true, github: false, passkey: false, ...prev, authenticated: false }))
      await queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
      setMobileOpen(false)
      navigate({ to: '/admin/login', replace: true })
    }
  }, [navigate, queryClient])

  // Global shortcuts: ⌘K palette, g d / g p / g m (plus g r, g s, g e mail, g v visitors) navigation, n = new post.
  useEffect(() => {
    let pendingG = 0
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false
      const tag = target.tagName
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable ||
        !!target.closest('.cm-editor')
      )
    }
    const onKeyDown = (e: KeyboardEvent) => {
      // The markdown editor uses ⌘K for links and marks the event as handled.
      if (e.defaultPrevented) return
      const key = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && !e.altKey && key === 'k') {
        e.preventDefault()
        setPaletteOpen((open) => !open)
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTyping(e.target)) return
      if (key === 'n') {
        e.preventDefault()
        navigate({ to: '/admin/posts/new' })
        return
      }
      if (pendingG && Date.now() - pendingG < 1600) {
        pendingG = 0
        const routes: Record<string, string> = {
          d: '/admin',
          p: '/admin/posts',
          m: '/admin/media',
          i: '/admin/inbox',
          r: '/admin/projects',
          s: '/admin/settings',
          a: '/admin/pages',
          e: '/admin/mail',
          v: '/admin/visitors',
        }
        const to = routes[key]
        if (to) {
          e.preventDefault()
          router.history.push(to)
        }
        return
      }
      if (key === 'g') {
        pendingG = Date.now()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate, router])

  const crumbs = useCrumbs(pathname)
  const unread = useUnread()
  const editing = /^\/admin\/(posts|pages|projects)\/./.test(pathname)

  return (
    <AppToastProvider>
      <a
        href="#admin-main"
        className="fixed top-2 left-2 z-[130] -translate-y-20 rounded-md bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground no-underline focus:translate-y-0"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh bg-background text-foreground">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-panel md:flex sb-collapsed:w-16">
          <SidebarBody rail unread={unread} onLogout={handleLogout} />
        </aside>

        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
          <DialogContent side="left" showClose={false} ariaLabel="Admin menu">
            <SidebarBody rail={false} unread={unread} onNavigate={() => setMobileOpen(false)} onLogout={handleLogout} />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="absolute top-1.5 right-1.5 grid size-11 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </DialogContent>
        </Dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* The editors have their own bar with Save in it, so on a phone this one scrolls away there. */}
          <header className={cn('sticky top-0 z-30 flex h-14 shrink-0 items-center gap-1 border-b border-border bg-background px-1.5 md:gap-2 md:px-4', editing && 'max-md:static')}>
            <Button
              variant="ghost"
              size="icon"
              className="relative md:hidden"
              aria-label={unread.mail + unread.replies ? `Open menu, ${unread.mail + unread.replies} unread` : 'Open menu'}
              onClick={() => setMobileOpen(true)}
            >
              <MenuIcon />
              {unread.mail + unread.replies ? <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-background bg-brand-text" /> : null}
            </Button>
            <Button variant="ghost" size="icon" className="max-md:hidden" aria-label="Toggle sidebar" title="Toggle sidebar" onClick={toggleCollapsed}>
              <PanelLeft />
            </Button>

            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex items-center gap-1.5 text-sm">
                {crumbs.map((c, i) => (
                  <li key={c.label} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 ? <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /> : null}
                    {c.href ? (
                      <Link to={c.href} className="tap truncate text-muted-foreground no-underline hover:text-foreground">
                        {c.label}
                      </Link>
                    ) : (
                      <span aria-current="page" className="truncate font-medium">
                        {c.label}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>

            <div className="ml-auto flex items-center gap-0.5 md:gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Search and jump to"
                className="pressable inline-flex size-11 cursor-pointer items-center justify-center gap-2 rounded-md text-sm text-muted-foreground hover:bg-muted md:h-9 md:touch:h-11 md:w-52 md:justify-start md:border md:border-border md:bg-card md:px-3 md:hover:border-input md:hover:bg-card"
              >
                <Search className="size-[18px] shrink-0 md:size-4" aria-hidden />
                <span className="hidden flex-1 text-left md:inline">Jump to…</span>
                <kbd className="hidden rounded-xs bg-muted px-1.5 py-0.5 font-mono text-xs md:inline">⌘K</kbd>
              </button>
              <ThemeToggle className="shadow-none" />
              <Menu>
                <MenuTrigger aria-label="Create new" className={buttonVariants({ variant: 'default', className: 'max-md:size-11 max-md:px-0 max-md:shadow-none md:h-9 md:w-auto md:px-3' })}>
                  <Plus />
                  <span className="hidden md:inline">New</span>
                </MenuTrigger>
                <MenuContent>
                  <MenuItem onClick={() => navigate({ to: '/admin/posts/new' })}>
                    <FileText /> Post
                    <kbd className="ml-auto font-mono text-xs text-muted-foreground touch:hidden">N</kbd>
                  </MenuItem>
                  <MenuItem onClick={() => navigate({ to: '/admin/pages/new' })}>
                    <BookOpen /> Page
                  </MenuItem>
                  <MenuItem onClick={() => navigate({ to: '/admin/projects/$id', params: { id: 'new' } })}>
                    <FolderGit2 /> Project
                  </MenuItem>
                </MenuContent>
              </Menu>
            </div>
          </header>

          <main id="admin-main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </AppToastProvider>
  )
}

export default AdminShell
