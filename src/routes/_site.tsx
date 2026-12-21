import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { navPagesQuery, nowPlayingQuery, settingsQuery } from '#/lib/queries'
import { ThemeToggle } from '#/components/theme-toggle'
import { CommandPalette, CommandPaletteTrigger } from '#/components/site/command-palette'
import { Container, Monogram } from '#/components/site/layout'
import { NavProgress } from '#/components/site/nav-progress'
import { Cursors } from '#/components/site/cursors'
import { Beacon } from '#/components/site/beacon'
import { Field, RevealController } from '#/components/site/ambient'
import { Button, buttonVariants } from '#/components/ui/button'
import { cn } from '#/lib/utils'

export const Route = createFileRoute('/_site')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(settingsQuery()), queryClient.ensureQueryData(navPagesQuery())]),
  component: SiteLayout,
})

const navLink =
  'rounded-xs text-sm font-medium text-muted-foreground no-underline transition-colors duration-[var(--duration-fast)] hover:text-foreground aria-[current=page]:text-foreground'

function SiteLayout() {
  const { data: pages } = useSuspenseQuery(navPagesQuery())
  const { data: s } = useSuspenseQuery(settingsQuery())
  const [open, setOpen] = useState(false)
  const links = [
    { to: '/projects', label: 'Work' },
    ...(s.blogEnabled ? [{ to: '/blog', label: 'Writing' }] : []),
    { to: '/about', label: 'About' },
    ...pages
      .filter((p) => p.slug !== 'about' && p.slug !== 'contact')
      .map((p) => ({ to: `/${p.slug}`, label: p.title })),
  ]

  return (
    <div className="flex min-h-dvh flex-col">
      <Field />
      <RevealController />
      <NavProgress />
      {s.cursorsEnabled ? <Cursors /> : null}
      <Beacon />
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <Container className="flex h-16 items-center gap-6">
          <Link to="/" aria-label={`${s.name}, home`} className="flex items-center gap-2.5 text-foreground no-underline">
            <Monogram size={30} />
            <b className="font-display text-[17px] font-bold tracking-[-0.02em]">{s.name}</b>
          </Link>
          <span className="flex-1" />
          <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className={navLink}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            <CommandPaletteTrigger />
            <ThemeToggle />
            <Link to="/contact" className={buttonVariants({ variant: 'ink', size: 'sm', className: 'hidden sm:inline-flex' })}>
              Contact
            </Link>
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
        </Container>
        <nav
          aria-label="Main, small screens"
          className={cn('border-t border-border bg-background px-5 py-3 md:hidden', open ? 'flex flex-col gap-1' : 'hidden')}
        >
          {[...links, { to: '/contact', label: 'Contact' }].map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-md px-2 py-2.5 text-[15px] font-medium text-muted-foreground no-underline aria-[current=page]:text-foreground"
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 pb-24 outline-hidden md:pb-24">
        <Outlet />
      </main>

      <SiteFooter />
      <CommandPalette />
    </div>
  )
}

function SiteFooter() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: track } = useQuery(nowPlayingQuery())
  const link = 'text-muted-foreground no-underline transition-colors hover:text-foreground'
  return (
    <footer className="border-t border-border">
      <Container className="flex flex-col gap-4 py-10 text-sm md:flex-row md:items-center md:gap-6">
        <div className="flex items-center gap-4">
          <Monogram />
          <span className="text-muted-foreground">
            © {new Date().getFullYear()} {s.name}
          </span>
        </div>
        <span className="hidden flex-1 md:block" />
        {track ? (
          <a href={track.url} target="_blank" rel="noopener noreferrer" className={cn(link, 'max-w-full truncate')}>
            {track.isPlaying ? 'Listening to' : 'Last played'}{' '}
            <span className="font-medium text-foreground">{track.title}</span> · {track.artist}
          </a>
        ) : null}
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {s.socials.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noopener noreferrer me" className={link}>
                {l.label}
              </a>
            </li>
          ))}
          {s.blogEnabled ? (
            <li>
              <a href="/rss.xml" className={link}>
                RSS
              </a>
            </li>
          ) : null}
        </ul>
      </Container>
    </footer>
  )
}
