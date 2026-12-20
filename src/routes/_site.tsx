import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { navPagesQuery, settingsQuery } from '#/lib/queries'
import { ThemeToggle } from '#/components/theme-toggle'
import { CommandPalette, CommandPaletteTrigger } from '#/components/site/command-palette'
import { NavProgress } from '#/components/site/nav-progress'
import { Button, buttonVariants } from '#/components/ui/button'
import { cn } from '#/lib/utils'

export const Route = createFileRoute('/_site')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(settingsQuery()), queryClient.ensureQueryData(navPagesQuery())]),
  component: SiteLayout,
})

const navLink =
  'rounded-xs px-1 py-1 text-sm font-medium text-muted-foreground no-underline transition-colors duration-[var(--duration-fast)] hover:text-foreground data-[status=active]:text-foreground'

function Monogram({ className }: { className?: string }) {
  return <img src="/brand/mark-lime.svg" alt="" width={28} height={28} className={cn('size-7', className)} />
}

function SiteLayout() {
  const { data: pages } = useSuspenseQuery(navPagesQuery())
  const { data: s } = useSuspenseQuery(settingsQuery())
  const [open, setOpen] = useState(false)
  const links = [
    { to: '/projects', label: 'Projects' },
    ...(s.blogEnabled ? [{ to: '/blog', label: 'Writing' }] : []),
    ...pages.map((p) => ({ to: `/${p.slug}`, label: p.title.replace(/^Get in touch$/i, 'Contact') })),
  ]

  return (
    <div className="flex min-h-dvh flex-col">
      <NavProgress />
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center gap-6 px-5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 font-display text-base font-bold no-underline" aria-label="Home">
            <Monogram />
            <span>{s.name}</span>
          </Link>
          <nav aria-label="Main" className="ml-4 hidden items-center gap-5 md:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className={navLink}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <CommandPaletteTrigger />
            <ThemeToggle />
            <a href={`mailto:${s.email}`} className={buttonVariants({ variant: 'primary', size: 'sm', className: 'hidden sm:inline-flex' })}>
              Get in touch
            </a>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={open ? 'Close menu' : 'Menu'}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
        <nav
          aria-label="Main, small screens"
          className={cn('border-t border-border bg-background px-5 py-3 md:hidden', open ? 'flex flex-col gap-1' : 'hidden')}
        >
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-md px-2 py-2.5 text-[15px] font-medium text-muted-foreground no-underline data-[status=active]:text-foreground"
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
          <a href={`mailto:${s.email}`} className={buttonVariants({ variant: 'primary', className: 'mt-2' })}>
            Get in touch
          </a>
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1120px] flex-1 px-5 pb-24 outline-hidden sm:px-6">
        <Outlet />
      </main>

      <SiteFooter />
      <CommandPalette />
    </div>
  )
}

function SiteFooter() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-5 py-12 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="flex items-start gap-3">
          <Monogram className="size-9" />
          <div>
            <p className="font-display text-base font-bold">{s.name}</p>
            <p className="text-sm text-muted-foreground">
              {s.tagline} · {s.location}
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {s.socials.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noopener noreferrer me" className="font-medium text-muted-foreground no-underline hover:text-foreground">
                {l.label}
              </a>
            </li>
          ))}
          <li>
            <a href={`mailto:${s.email}`} className="font-medium text-muted-foreground no-underline hover:text-foreground">
              Email
            </a>
          </li>
          {s.blogEnabled ? (
            <li>
              <a href="/rss.xml" className="font-medium text-muted-foreground no-underline hover:text-foreground">
                RSS
              </a>
            </li>
          ) : null}
        </ul>
      </div>
      <p className="mx-auto w-full max-w-[1120px] px-5 pb-10 text-xs text-muted-foreground sm:px-6">
        © {new Date().getFullYear()} {s.name}
      </p>
    </footer>
  )
}
