import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Cloud, Code, Database, Layout, Server, Smartphone, Terminal, Zap, type LucideIcon } from 'lucide-react'
import { aboutQuery, settingsQuery } from '#/lib/queries'
import type { AboutLink, AboutPageData } from '#/lib/types'
import { AskLine } from '#/components/site/ask'
import { ContactBand, Container, Eyebrow, SplitSection, monoMeta, sectionGap } from '#/components/site/layout'
import { pageTop } from '#/components/site/page-header'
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
    <SmartLink href={link.href} className={buttonVariants({ variant, size: 'xl' })}>
      {link.label}
    </SmartLink>
  )
}

function AboutPage() {
  const { data: a } = useSuspenseQuery(aboutQuery())
  const { data: s } = useSuspenseQuery(settingsQuery())

  return (
    <Container className={pageTop}>
      <header className="flex flex-col-reverse gap-10 md:flex-row md:items-end md:justify-between md:gap-12">
        <div className="seq min-w-0">
          {a.badge ? <Eyebrow className="mb-6">{a.badge}</Eyebrow> : null}
          <h1 className="type-page md:text-[clamp(4rem,1rem+8.4vw,8.5rem)]">{a.headline}</h1>
        </div>
        {/* The one tilted thing on the page. It straightens up when you say hello. */}
        <span className="relative block w-fit shrink-0 pb-5 pl-7 md:pb-9 md:pl-14">
          <span aria-hidden className="pop absolute bottom-0 left-0 size-20 rounded-full bg-peach md:size-32 lg:size-36" />
          <span className="pop relative block [--d:140ms]">
          <img
            src="/brand/mark-lime.svg"
            alt={s.name}
            width={176}
            height={176}
            className="size-24 -rotate-6 rounded-[24%] transition-[rotate] duration-(--duration-enter) ease-(--ease-spring) hover:rotate-0 md:size-36 lg:size-44"
          />
          </span>
        </span>
      </header>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-12 md:mt-20 lg:grid-cols-12">
        <div className="rise min-w-0 [--d:160ms] lg:col-span-7">
          <Prose
            html={a.introHtml}
            page="about"
            className="prose prose-rh max-w-[40rem] [&>*:first-child]:mt-0 [&>p]:text-[length:var(--size-lead)] [&>p]:leading-[1.55] [&>p:not(:first-child)]:text-muted-foreground"
          />
          <div className="mt-10 flex flex-col gap-2.5 sm:flex-row">
            <Cta link={a.primaryCta} variant="ink" />
            <Cta link={a.secondaryCta} variant="default" />
          </div>
        </div>
        {a.facts.length ? (
          <dl className="rise self-start border-b border-border [--d:220ms] lg:col-span-5 lg:mt-1.5">
            {a.facts.map((f, i) => (
              <div key={i} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-t border-border py-4">
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      <AskLine className="mt-16 md:mt-24">Ask what this page doesn’t say</AskLine>

      {a.what.length ? (
        <SplitSection id="what-title" title={a.whatTitle} className={sectionGap}>
          <ul className="reveal-stagger">
            {a.what.map((w, i) => {
              const Icon = ICONS[w.icon]
              return (
                <li key={i} className="group grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-5 border-t border-border py-7 last:border-b md:gap-x-7 md:py-8">
                  <span
                    className={cn(
                      'grid size-11 place-items-center rounded-lg text-[#16140f] transition-[rotate,scale] duration-(--duration-enter) ease-(--ease-spring) group-hover:-rotate-6 group-hover:scale-110',
                      TONES[w.tone],
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-x-7">
                    <h3 className="type-sub pt-2.5 md:text-[1.375rem]">{w.title}</h3>
                    <p className="mt-2 leading-[1.65] text-muted-foreground md:mt-0 md:pt-2.5">{w.body}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </SplitSection>
      ) : null}

      {a.experience.length ? (
        <SplitSection id="experience-title" title={a.experienceTitle} className={sectionGap}>
          <ol className="reveal-stagger">
            {a.experience.map((e, i) => (
              <li key={i} className="border-t border-border py-7 last:border-b md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-baseline md:gap-x-8 md:py-8">
                <div className="min-w-0">
                  <h3 className="type-title">{e.role}</h3>
                  <p className="mt-1.5 text-muted-foreground">{e.org}</p>
                </div>
                <p className={cn(monoMeta, 'mt-3 whitespace-nowrap md:mt-0')}>{e.period}</p>
              </li>
            ))}
          </ol>
        </SplitSection>
      ) : null}

      {a.tools.length ? (
        <SplitSection id="tools-title" title={a.toolsTitle} className={sectionGap}>
          <ul className="reveal type-title flex flex-wrap gap-x-[0.7em] gap-y-1 leading-[1.4]">
            {a.tools.map((t, i) => (
              <li key={i} className="text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground">
                {t}
              </li>
            ))}
          </ul>
        </SplitSection>
      ) : null}

      <ContactBand />
    </Container>
  )
}
