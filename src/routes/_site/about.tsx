import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Cloud, Code, Database, Layout, Server, Smartphone, Terminal, Zap, type LucideIcon } from 'lucide-react'
import { aboutQuery, settingsQuery } from '#/lib/queries'
import type { AboutLink, AboutPageData } from '#/lib/types'
import { Container, SectionHead, StaticChip, monoMeta, sectionGap } from '#/components/site/layout'
import { SmartLink } from '#/components/site/smart-link'
import { buttonVariants } from '#/components/ui/button'
import { cn } from '#/lib/utils'
import { seo, pageJsonLd, ogImagePath } from '#/lib/seo'
import { Prose } from '#/components/site/prose'

export const Route = createFileRoute('/_site/about')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(aboutQuery()), queryClient.ensureQueryData(settingsQuery())]),
  head: ({ loaderData }) => {
    const a = loaderData?.[0]
    if (!a) return { meta: [] }
    return seo({
      title: a.seoTitle,
      description: a.seoDescription,
      path: '/about',
      image: ogImagePath('site-about'),
      type: 'profile',
      jsonLd: [pageJsonLd({ title: a.seoTitle, description: a.seoDescription, path: '/about' })],
    })
  },
  component: AboutPage,
})

const ICONS: Record<AboutPageData['what'][number]['icon'], LucideIcon> = {
  layout: Layout,
  server: Server,
  zap: Zap,
  smartphone: Smartphone,
  code: Code,
  cloud: Cloud,
  terminal: Terminal,
  database: Database,
}

const TONES: Record<AboutPageData['what'][number]['tone'], string> = {
  aqua: 'bg-aqua',
  brand: 'bg-brand',
  lilac: 'bg-lilac',
  peach: 'bg-peach',
}

function Cta({ link, variant }: { link: AboutLink; variant: 'ink' | 'default' }) {
  if (!link.label) return null
  return (
    <SmartLink href={link.href} className={buttonVariants({ variant, size: 'lg' })}>
      {link.label}
    </SmartLink>
  )
}

function AboutPage() {
  const { data: a } = useSuspenseQuery(aboutQuery())
  const { data: s } = useSuspenseQuery(settingsQuery())

  return (
    <Container className="pt-10 md:pt-16">
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <div className="seq">
          {a.badge ? (
            <span className="inline-flex h-[22px] items-center rounded-xs bg-brand px-2 text-[11.5px] font-semibold text-brand-foreground">
              {a.badge}
            </span>
          ) : null}
          <h1 className="mt-6 mb-7 font-display text-[clamp(2.75rem,1.5rem+5vw,4.5rem)] leading-none font-bold tracking-[-0.035em] text-balance">
            {a.headline}
          </h1>
          <Prose html={a.introHtml} page="about" className="prose prose-rh max-w-[620px]" />
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Cta link={a.primaryCta} variant="ink" />
            <Cta link={a.secondaryCta} variant="default" />
          </div>
        </div>

        <aside className="lg:sticky lg:top-24">
          <div className="relative flex h-[260px] items-center justify-center overflow-hidden rounded-3xl border border-border bg-panel md:h-[300px]">
            <svg aria-hidden viewBox="0 0 100 100" className="disc-in absolute -bottom-8 -left-8 size-[180px]">
              <circle cx="50" cy="50" r="50" fill="var(--peach)" />
            </svg>
            <img
              src="/brand/mark-lime.svg"
              alt={s.name}
              width={170}
              height={170}
              className="pop relative size-[150px] -rotate-6 rounded-[40px] transition-[rotate] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] [--d:260ms] hover:-rotate-3 md:size-[170px]"
            />
          </div>
          {a.facts.length ? (
            <dl className="rise mt-5 rounded-2xl border border-border bg-card px-5 py-2 [--d:380ms]">
              {a.facts.map((f, i) => (
                <div key={i} className="grid grid-cols-[110px_1fr] gap-4 border-t border-border py-3.5 first:border-t-0">
                  <dt className="text-sm text-muted-foreground">{f.label}</dt>
                  <dd className="text-[15px] font-medium">{f.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </aside>
      </div>

      {a.what.length ? (
        <section className={sectionGap}>
          <SectionHead title={a.whatTitle} />
          <div className="reveal-stagger grid gap-5 md:grid-cols-3">
            {a.what.map((w, i) => {
              const Icon = ICONS[w.icon]
              return (
                <div
                  key={i}
                  className="group rounded-2xl border border-border bg-card p-6 transition-[border-color,translate] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] hover:-translate-y-1 hover:border-input"
                >
                  <span
                    className={cn(
                      'mb-5 grid size-11 place-items-center rounded-lg text-[#16140f] transition-[rotate,scale] duration-[var(--duration-base)] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110',
                      w.tone === 'brand' ? 'group-hover:-rotate-12' : 'group-hover:rotate-6',
                      TONES[w.tone],
                      w.tone === 'brand' && '-rotate-6',
                    )}
                  >
                    <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
                  </span>
                  <h3 className="mb-2 font-display text-[22px] leading-tight font-bold tracking-[-0.015em]">{w.title}</h3>
                  <p className="text-[15px] leading-6 text-muted-foreground">{w.body}</p>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}

      {a.experience.length || a.tools.length ? (
        <section className={cn(sectionGap, 'grid gap-12 lg:gap-16', a.experience.length && a.tools.length && 'lg:grid-cols-[1.25fr_1fr]')}>
          {a.experience.length ? (
            <div>
              <SectionHead title={a.experienceTitle} />
              <ul className="reveal-stagger">
                {a.experience.map((e, i) => (
                  <li key={i} className="grid gap-1 border-t border-border py-5 sm:grid-cols-[150px_1fr] sm:gap-6">
                    <span className={monoMeta}>{e.period}</span>
                    <span>
                      <span className="block font-display text-xl leading-tight font-bold tracking-[-0.01em]">{e.role}</span>
                      <span className="text-[15px] text-muted-foreground">{e.org}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {a.tools.length ? (
            <div>
              <SectionHead title={a.toolsTitle} />
              <div className="reveal-stagger flex flex-wrap gap-2">
                {a.tools.map((t, i) => (
                  <StaticChip key={i} className="transition-[background-color,translate] duration-[var(--duration-fast)] hover:-translate-y-0.5 hover:bg-muted">
                    {t}
                  </StaticChip>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </Container>
  )
}
