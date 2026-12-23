import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { askEnabledQuery, navPagesQuery, nowPlayingQuery, settingsQuery } from '#/lib/queries'
import { ThemeToggle } from '#/components/theme-toggle'
import { CommandPaletteHost, CommandPaletteTrigger, openCommandPalette } from '#/components/site/command-palette-trigger'
import { Arrow, Container, Monogram } from '#/components/site/layout'
import { Equalizer } from '#/components/site/now-playing'
import { NavProgress } from '#/components/site/nav-progress'
import { Cursors } from '#/components/site/cursors'
import { Beacon } from '#/components/site/beacon'
import { Field, RevealController } from '#/components/site/ambient'
import { buttonVariants } from '#/components/ui/button'
import { cn } from '#/lib/utils'

export const Route = createFileRoute('/_site')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(settingsQuery()), queryClient.ensureQueryData(navPagesQuery()), queryClient.prefetchQuery(askEnabledQuery())]),
  component: SiteLayout,
})

const navLink =
  'inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium text-muted-foreground no-underline transition-colors duration-(--duration-fast) hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground'

/** Two lines that cross into a close icon. */
function MenuIcon({ open }: { open: boolean }) {
  const line = 'absolute left-0 h-[1.75px] w-5 rounded-full bg-current transition-transform duration-(--duration-base) ease-(--ease-out)'
  return (
    <span aria-hidden className="relative block h-5 w-5">
      <span className={cn(line, 'top-[6px]', open && 'translate-y-[3px] rotate-45')} />
      <span className={cn(line, 'top-[12px]', open && '-translate-y-[3px] -rotate-45')} />
    </span>
  )
}

function SiteLayout() {
  const { data: pages } = useSuspenseQuery(navPagesQuery())
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: canAsk } = useQuery(askEnabledQuery())
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const wide = window.matchMedia('(min-width: 768px)')
    const close = () => setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    wide.addEventListener('change', close)
    return () => {
      window.removeEventListener('keydown', onKey)
      wide.removeEventListener('change', close)
    }
  }, [open])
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
      <header className="site-header sticky top-0 z-30 bg-background">
        <Container className="flex h-16 items-center gap-2">
          <Link
            to="/"
            aria-label={`${s.name}, home`}
            className="group flex min-h-11 min-w-0 items-center gap-2.5 text-foreground no-underline"
            onClick={() => setOpen(false)}
          >
            <Monogram size={30} className="transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:scale-105 group-active:scale-95" />
            <b className="truncate font-display text-[17px] font-bold tracking-[-0.02em]">{s.name}</b>
          </Link>
          <span className="flex-1" />
          <nav aria-label="Main" className="mr-2 hidden items-center gap-0.5 md:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className={navLink}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5">
            <CommandPaletteTrigger />
            <ThemeToggle className="size-11 rounded-full shadow-none md:size-9 md:rounded-sm md:shadow-[inset_0_0_0_1px_var(--input)]" />
            <Link to="/contact" className={buttonVariants({ variant: 'ink', size: 'md', className: 'hidden md:inline-flex' })}>
              Contact
            </Link>
            <button
              type="button"
              className="pressable -mr-2.5 grid size-11 cursor-pointer place-items-center rounded-full hover:bg-muted active:scale-[0.94] md:hidden"
              aria-label={open ? 'Close menu' : 'Menu'}
              aria-expanded={open}
              aria-controls="site-menu"
              onClick={() => setOpen(!open)}
            >
              <MenuIcon open={open} />
            </button>
          </div>
        </Container>
        {open ? (
          <nav
            id="site-menu"
            data-menu="open"
            aria-label="Main, small screens"
            className="absolute inset-x-0 top-full flex h-[calc(100dvh-4rem)] flex-col overflow-y-auto overscroll-contain bg-background px-5 pt-4 pb-8 md:hidden"
          >
            <ul className="seq">
              {links.map((l) => (
                <li key={l.to} className="border-b border-border">
                  <Link
                    to={l.to}
                    className="type-section flex min-h-[4.5rem] items-center justify-between gap-4 text-foreground no-underline active:text-muted-foreground"
                    onClick={() => setOpen(false)}
                  >
                    <span className="min-w-0 truncate py-2">{l.label}</span>
                    <Arrow className="size-5 text-muted-foreground" />
                  </Link>
                </li>
              ))}
              {canAsk ? (
                <li className="border-b border-border">
                  <button
                    type="button"
                    className="type-section flex min-h-[4.5rem] w-full cursor-pointer items-center justify-between gap-4 text-left text-foreground active:text-muted-foreground"
                    onClick={() => {
                      setOpen(false)
                      openCommandPalette({ ask: true })
                    }}
                  >
                    <span className="min-w-0 truncate py-2">Ask</span>
                    <Arrow className="size-5 text-muted-foreground" />
                  </button>
                </li>
              ) : null}
            </ul>
            <div className="rise mt-auto pt-10 [--d:180ms]">
              <Link to="/contact" className={buttonVariants({ variant: 'ink', size: 'xl', className: 'w-full' })} onClick={() => setOpen(false)}>
                Contact
              </Link>
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main" tabIndex={-1} className="flex-1 pb-20 outline-hidden md:pb-28">
        <Outlet />
      </main>

      <SiteFooter links={links} />
      <CommandPaletteHost />
    </div>
  )
}

function SiteFooter({ links }: { links: { to: string; label: string }[] }) {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: track } = useQuery(nowPlayingQuery())
  const link = 'group tap text-muted-foreground no-underline transition-colors duration-(--duration-fast) hover:text-foreground'
  return (
    <footer className="border-t border-border bg-background">
      <Container className="py-10 text-[15px] md:py-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-12">
          <div className="col-span-2 min-w-0 md:col-span-6">
            <Link to="/" aria-label={`${s.name}, home`} className="inline-flex min-h-11 items-center gap-3 text-foreground no-underline">
              <Monogram size={30} />
              <span className="type-sub">{s.name}</span>
            </Link>
            <p className="mt-1 text-muted-foreground">{s.tagline}</p>
          </div>
          <nav aria-label="Footer" className="md:col-span-3">
            <ul className="md:space-y-2.5">
              {[...links, { to: '/contact', label: 'Contact' }].map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className={link}>
                    <span className="link-line before:opacity-0">{l.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <ul className="md:col-span-3 md:space-y-2.5">
            {s.socials.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noopener noreferrer me" className={link}>
                  <span className="link-line before:opacity-0">{l.label}</span>
                </a>
              </li>
            ))}
            {s.blogEnabled ? (
              <li>
                <a href="/rss.xml" className={link}>
                  <span className="link-line before:opacity-0">RSS</span>
                </a>
              </li>
            ) : null}
          </ul>
        </div>
        <div className="mt-10 flex flex-col gap-1 text-sm text-muted-foreground md:mt-14 md:min-h-6 md:flex-row md:items-center md:justify-between md:gap-8">
          {/* Always present, so the line below never moves when the track arrives. */}
          <div className="flex min-h-11 min-w-0 items-center md:order-2 md:min-h-0">
            {track ? (
              <a
                href={track.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 min-w-0 items-center gap-2.5 no-underline transition-colors duration-(--duration-fast) hover:text-foreground md:min-h-0"
              >
                {track.isPlaying ? <Equalizer className="shrink-0 text-brand-text" /> : null}
                <span className="min-w-0 truncate">
                  {track.isPlaying ? 'Listening to' : 'Last played'} <span className="font-medium text-foreground">{track.title}</span> by {track.artist}
                </span>
              </a>
            ) : null}
          </div>
          <span className="shrink-0">
            © {new Date().getFullYear()} {s.name}
          </span>
        </div>
      </Container>
    </footer>
  )
}
