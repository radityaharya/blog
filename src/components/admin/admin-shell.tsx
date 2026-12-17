import { useQueryClient } from '@tanstack/react-query'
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
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  X,
  type LucideIcon,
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
  { to: '/admin/projects', label: 'Projects', icon: FolderGit2 },
  { to: '/admin/media', label: 'Media', icon: ImageIcon },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

const crumbLabels: Record<string, string> = {
  posts: 'Posts',
  pages: 'Pages',
  projects: 'Projects',
  media: 'Media',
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

function SidebarBody({
  collapsed,
  onNavigate,
  onLogout,
}: {
  collapsed: boolean
  onNavigate?: () => void
  onLogout: () => void
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          'flex h-14 shrink-0 items-center gap-2 border-b-2 border-line px-3',
          collapsed && 'justify-center px-2',
        )}
      >
        <Link
          to="/admin"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2 no-underline"
          aria-label="Admin dashboard"
        >
          <img src="/stickers/mascot.webp" alt="" width={30} height={30} className="size-8 shrink-0" />
          {!collapsed ? (
            <span className="truncate font-display text-base leading-none text-text">admin press</span>
          ) : null}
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
              title={collapsed ? item.label : undefined}
              aria-label={collapsed ? item.label : undefined}
              className={cn(
                'flex h-10 items-center gap-2.5 rounded-md border-2 border-transparent px-2.5 text-sm font-black text-text-2 no-underline transition-colors hover:border-line hover:bg-surface hover:text-text data-[status=active]:border-line data-[status=active]:bg-accent data-[status=active]:text-ink data-[status=active]:shadow-pop-1',
                collapsed && 'justify-center px-0',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </Link>
          )
        })}
      </nav>

      <div className="flex shrink-0 flex-col gap-1 border-t-2 border-line p-2">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          title={collapsed ? 'View site' : undefined}
          aria-label={collapsed ? 'View site' : undefined}
          className={cn(
            'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-bold text-text-2 no-underline transition-colors hover:bg-surface hover:text-text',
            collapsed && 'justify-center px-0',
          )}
        >
          <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
          {!collapsed ? 'View site' : null}
        </a>
        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? 'Log out' : undefined}
          aria-label={collapsed ? 'Log out' : undefined}
          className={cn(
            'flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-bold text-text-2 transition-colors hover:bg-red hover:text-ink',
            collapsed && 'justify-center px-0',
          )}
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          {!collapsed ? 'Log out' : null}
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
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('admin-sidebar-collapsed') === '1')
    } catch {
      // ignore storage failures
    }
  }, [])

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('admin-sidebar-collapsed', next ? '1' : '0')
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const handleLogout = useCallback(async () => {
    try {
      await logout()
    } finally {
      queryClient.setQueryData(authQuery().queryKey, { authenticated: false, configured: true })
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
          className={cn(
            'relative sticky top-0 hidden h-dvh shrink-0 flex-col border-r-2 border-line bg-surface-2 transition-[width] duration-150 md:flex',
            collapsed ? 'w-16' : 'w-56 lg:w-60',
          )}
        >
          <SidebarBody collapsed={collapsed} onLogout={handleLogout} />
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="absolute top-[4.1rem] -right-3 z-20 grid size-6 cursor-pointer place-items-center rounded-md border-2 border-line bg-surface text-text shadow-pop-1 hover:bg-yellow"
          >
            {collapsed ? <PanelLeftOpen className="size-3.5" /> : <PanelLeftClose className="size-3.5" />}
          </button>
        </aside>

        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
          <DialogContent side="left" showClose={false} ariaLabel="Admin menu">
            <div className="relative h-full">
              <SidebarBody
                collapsed={false}
                onNavigate={() => setMobileOpen(false)}
                onLogout={handleLogout}
              />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="absolute top-3 right-3 grid size-8 cursor-pointer place-items-center rounded-md border-2 border-line bg-surface text-text shadow-pop-1 hover:bg-yellow"
              >
                <X className="size-4" />
              </button>
            </div>
          </DialogContent>
        </Dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b-2 border-line bg-bg px-3 sm:gap-3 sm:px-5">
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
              <ol className="flex items-center gap-1.5 font-mono text-xs font-bold text-text-2">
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
                className="pressable inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border-2 border-line bg-surface px-2 text-sm font-bold text-text-2 shadow-pop-1 hover:bg-surface-2 sm:w-44 sm:px-3"
              >
                <Search className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden flex-1 text-left text-text-3 sm:inline">Jump to…</span>
                <kbd className="hidden rounded-sm border-2 border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-2 sm:inline">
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
