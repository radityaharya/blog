import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import {
  BookOpen,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderGit2,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Plug,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  UserRound,
  X,
  type LucideIcon,
  Users,
  Mail,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { logout } from '#/server/auth'
import { ThemeToggle } from '#/components/theme-toggle'
import { Button, buttonVariants } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { AppToastProvider } from '#/components/ui/toast'
import { authQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { CommandPalette } from './command-palette'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  exact?: boolean
}

const NAV: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/admin/posts', label: 'Posts', icon: FileText },
  { to: '/admin/pages', label: 'Pages', icon: BookOpen },
  { to: '/admin/about', label: 'About', icon: UserRound },
  { to: '/admin/projects', label: 'Projects', icon: FolderGit2 },
  { to: '/admin/media', label: 'Media', icon: ImageIcon },
  { to: '/admin/visitors', label: 'Visitors', icon: Users },
  { to: '/admin/mail', label: 'Mail', icon: Mail },
  { to: '/admin/inbox', label: 'Form replies', icon: Inbox },
  { to: '/admin/mcp', label: 'MCP', icon: Plug },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

const crumbLabels: Record<string, string> = {
  posts: 'Posts',
  pages: 'Pages',
  about: 'About',
  projects: 'Projects',
  media: 'Media',
  visitors: 'Visitors',
  mail: 'Mail',
  inbox: 'Form replies',
  mcp: 'MCP',
  settings: 'Settings',
  new: 'New',
}

function useCrumbs(pathname: string) {
  const segments = pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  const crumbs: { label: string; href?: string }[] = [{ label: 'Admin', href: '/admin' }]
  if (!segments.length) return crumbs
  let href = '/admin'
  segments.forEach((seg, i) => {
    href += `/${seg}`
    const isLast = i === segments.length - 1
    let label = crumbLabels[seg]
    if (!label) {
      if (segments[i - 1] === 'posts') label = 'Edit post'
      else if (segments[i - 1] === 'pages') label = 'Edit page'
      else label = decodeURIComponent(seg)
    }
    // Only link intermediate static sections; dynamic ids edit routes can link too.
    crumbs.push({ label, href: isLast ? undefined : href })
  })
  return crumbs
}

/** `rail` = desktop sidebar, which can collapse to icons via <html data-sidebar="collapsed"> (CSS only, no hydration jump). */
function SidebarBody({
  rail,
  onNavigate,
  onLogout,
}: {
  rail: boolean
  onNavigate?: () => void
  onLogout: () => void
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn('flex h-14 shrink-0 items-center gap-2 border-b border-border px-3', rail && 'sb-collapsed:justify-center sb-collapsed:px-2')}
      >
        <Link
          to="/admin"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2 no-underline"
          aria-label="Admin dashboard"
        >
          <img src="/brand/mark-lime.svg" alt="" width={28} height={28} className="size-7 shrink-0" />
          <span className={cn('truncate font-display text-base leading-none text-text', rail && 'sb-collapsed:hidden')}>Admin</span>
        </Link>
      </div>

      <nav aria-label="Admin" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        {NAV.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: !!item.exact }}
              onClick={onNavigate}
              title={item.label}
              className={cn(
                'flex h-10 items-center gap-2.5 rounded-md border border-transparent px-2.5 text-sm font-semibold text-text-2 no-underline transition-colors hover:border-border hover:bg-surface hover:text-text data-[status=active]:border-border data-[status=active]:bg-muted data-[status=active]:text-foreground',
                rail && 'sb-collapsed:justify-center sb-collapsed:px-0',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className={cn('truncate', rail && 'sb-collapsed:hidden')}>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="flex shrink-0 flex-col gap-1 border-t border-border p-2">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          title="View site"
          className={cn(
            'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-semibold text-text-2 no-underline transition-colors hover:bg-surface hover:text-text',
            rail && 'sb-collapsed:justify-center sb-collapsed:px-0',
          )}
        >
          <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
          <span className={cn(rail && 'sb-collapsed:hidden')}>View site</span>
        </a>
        <button
          type="button"
          onClick={onLogout}
          title="Log out"
          className={cn(
            'flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-semibold text-text-2 transition-colors hover:bg-destructive-soft hover:text-foreground',
            rail && 'sb-collapsed:justify-center sb-collapsed:px-0',
          )}
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          <span className={cn(rail && 'sb-collapsed:hidden')}>Log out</span>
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
      queryClient.setQueryData(authQuery().queryKey, (prev) => ({ configured: true, github: false, ...prev, authenticated: false }))
      await queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
      setMobileOpen(false)
      navigate({ to: '/admin/login', replace: true })
    }
  }, [navigate, queryClient])

  // Global shortcuts: ⌘K palette, g d / g p / g m (plus g r, g s) navigation, n = new post.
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

  return (
    <AppToastProvider>
      <div className="flex min-h-dvh bg-bg text-text">
        <aside
          className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-surface-2 md:flex lg:w-60 sb-collapsed:w-16 sb-collapsed:lg:w-16"
        >
          <SidebarBody rail onLogout={handleLogout} />
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
            className="absolute top-[4.1rem] -right-3 z-20 grid size-6 cursor-pointer place-items-center rounded-md border border-border bg-surface text-text hover:bg-muted"
          >
            <PanelLeftClose className="size-3.5 sb-collapsed:hidden" />
            <PanelLeftOpen className="hidden size-3.5 sb-collapsed:block" />
          </button>
        </aside>

        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
          <DialogContent side="left" showClose={false} ariaLabel="Admin menu">
            <div className="relative h-full">
              <SidebarBody
                rail={false}
                onNavigate={() => setMobileOpen(false)}
                onLogout={handleLogout}
              />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="absolute top-3 right-3 grid size-8 cursor-pointer place-items-center rounded-md border border-border bg-surface text-text  hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
          </DialogContent>
        </Dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-bg px-3 sm:gap-3 sm:px-5">
            <Button
              variant="default"
              size="icon"
              className="md:hidden"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
            >
              <MenuIcon />
            </Button>

            <nav aria-label="Breadcrumb" className="hidden min-w-0 sm:block">
              <ol className="flex items-center gap-1.5 font-mono text-xs font-semibold text-text-2">
                {crumbs.map((c, i) => (
                  <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 ? <ChevronRight className="size-3 shrink-0 text-text-3" aria-hidden="true" /> : null}
                    {c.href ? (
                      <Link to={c.href} className="truncate no-underline hover:text-text hover:underline">
                        {c.label}
                      </Link>
                    ) : (
                      <span className="truncate text-text">{c.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open command palette"
                className="pressable inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-2 text-sm font-semibold text-text-2  hover:bg-surface-2 sm:w-44 sm:px-3"
              >
                <Search className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden flex-1 text-left text-text-3 sm:inline">Jump to…</span>
                <kbd className="hidden rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-2 sm:inline">
                  ⌘K
                </kbd>
              </button>
              <ThemeToggle />
              <Link
                to="/admin/posts/new"
                aria-label="New post"
                className={buttonVariants({ variant: 'primary', size: 'md', className: 'px-2.5 sm:px-4' })}
              >
                <Plus />
                <span className="hidden sm:inline">New post</span>
              </Link>
            </div>
          </header>

          <main id="admin-main" className="min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </AppToastProvider>
  )
}

export default AdminShell
