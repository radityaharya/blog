import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Menu, Rss } from 'lucide-react'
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
  'rounded-full border-2 border-transparent px-3.5 py-1.5 text-sm font-black no-underline text-text transition-[background-color,border-color,box-shadow] hover:border-line hover:bg-surface data-[status=active]:border-ink data-[status=active]:bg-yellow data-[status=active]:text-ink data-[status=active]:shadow-[2px_2px_0_var(--ink)]'

function SiteLayout() {
  const { data: pages } = useSuspenseQuery(navPagesQuery())
  const [open, setOpen] = useState(false)
  const links = [
    { to: '/blog', label: 'Writing' },
    { to: '/projects', label: 'Projects' },
    ...pages.map((p) => ({ to: `/${p.slug}`, label: p.title.replace(/^Get in touch$/i, 'Contact') })),
  ]

  return (
    <div className="flex min-h-dvh flex-col">
      <NavProgress />
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-3 py-2 font-black focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b-2 border-line bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/85">
        <div className="mx-auto flex h-15 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-2 font-display text-xl leading-none no-underline">
            <img
              src="/stickers/mascot.webp"
              alt=""
              width={32}
              height={32}
              className="size-9 transition-transform duration-300 ease-pop group-hover:-rotate-12 group-hover:scale-110"
            />
            <span>
              raditya<span className="text-accent-text">harya</span>
            </span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className={navLink}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-2">
            <CommandPaletteTrigger />
            <a href="/rss.xml" aria-label="RSS feed" title="RSS feed" className={buttonVariants({ size: 'icon' })}>
              <Rss />
            </a>
            <ThemeToggle />
            <Button size="icon" className="md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
              <Menu />
            </Button>
          </div>
        </div>
        <nav
          aria-label="Main, small screens"
          className={cn('border-t-2 border-line bg-bg px-4 py-3 md:hidden', open ? 'flex flex-col gap-1' : 'hidden')}
        >
          {links.map((l) => (
            <Link key={l.to} to={l.to} className={navLink} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 sm:px-6">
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
    <footer className="border-t-2 border-line bg-surface-2">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div className="flex flex-col gap-2">
          <p className="font-display text-xl">{s.name}</p>
          <p className="text-sm text-text-2">
            {s.tagline} · {s.location}
          </p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {s.socials.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noopener noreferrer me" className={buttonVariants({ size: 'sm' })}>
                {l.label}
              </a>
            </li>
          ))}
          <li>
            <a href={`mailto:${s.email}`} className={buttonVariants({ size: 'sm', variant: 'primary' })}>
              Email me
            </a>
          </li>
        </ul>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-8 font-mono text-xs text-text-3 sm:px-6">
        © {new Date().getFullYear()} · content CC BY 4.0 · built on TanStack Start + Cloudflare Workers
      </p>
    </footer>
  )
}
