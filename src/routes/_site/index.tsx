import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { githubStatsQuery, nowPlayingQuery, postsQuery, projectsQuery, settingsQuery, spotifyTopQuery } from '#/lib/queries'
import { Hero } from '#/components/site/hero'
import { Arrow, Container, SectionHead, sectionGap } from '#/components/site/layout'
import { LatelySection } from '#/components/site/lately'
import { PostRow } from '#/components/site/post-row'
import { SmartLink } from '#/components/site/smart-link'
import { ProjectCard } from '#/components/site/project-card'
import { buttonVariants } from '#/components/ui/button'
import { seo } from '#/lib/seo'

export const Route = createFileRoute('/_site/')({
  loader: async ({ context: { queryClient } }) => {
    const settings = await queryClient.ensureQueryData(settingsQuery())
    // Non-critical: start these now, don't block the first paint on them.
    void queryClient.prefetchQuery(githubStatsQuery())
    void queryClient.prefetchQuery(nowPlayingQuery())
    void queryClient.prefetchQuery(spotifyTopQuery())
    await queryClient.ensureQueryData(projectsQuery())
    if (settings.blogEnabled) await queryClient.ensureQueryData(postsQuery())
  },
  head: () => seo({ path: '/', image: '/og/home.png' }),
  component: Home,
})

const more = 'inline-flex items-center gap-1.5 text-[15px] font-medium text-brand-text underline underline-offset-[3px] decoration-1'

function Home() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: projects } = useSuspenseQuery(projectsQuery())
  const { data: posts } = useQuery({ ...postsQuery(), enabled: s.blogEnabled })
  const shown = projects.slice(0, 3)

  return (
    <Container className="pt-6">
      <Hero badge={s.tagline} title={s.heroTitle} body={s.heroBody}>
        {s.heroPrimaryCta.label ? (
          <SmartLink href={s.heroPrimaryCta.href} className={buttonVariants({ variant: 'onLime', size: 'lg' })}>
            {s.heroPrimaryCta.label}
            <Arrow className="text-[#C9F25D]" />
          </SmartLink>
        ) : null}
        {s.heroSecondaryCta.label ? (
          <SmartLink href={s.heroSecondaryCta.href} className={buttonVariants({ variant: 'onLimeGhost', size: 'lg' })}>
            {s.heroSecondaryCta.label}
          </SmartLink>
        ) : null}
      </Hero>

      {shown.length ? (
        <section aria-labelledby="work-title" className={sectionGap}>
          <SectionHead id="work-title" eyebrow="01" title="Selected work">
            <Link to="/projects" className={more}>
              All projects
            </Link>
          </SectionHead>
          <div className="reveal-stagger grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((p, i) => (
              <ProjectCard key={p.id} project={p} index={i} />
            ))}
          </div>
        </section>
      ) : null}

      <LatelySection eyebrow="02" />

      {s.blogEnabled && posts?.length ? (
        <section aria-labelledby="writing-title" className={sectionGap}>
          <SectionHead id="writing-title" eyebrow="03" title="Writing">
            <Link to="/blog" className={more}>
              All posts
            </Link>
          </SectionHead>
          <ul className="reveal-stagger border-b border-border">
            {posts.slice(0, 4).map((post) => (
              <PostRow key={post.id} post={post} />
            ))}
          </ul>
        </section>
      ) : null}

      <section className={sectionGap}>
        <div className="reveal flex flex-col gap-8 rounded-3xl bg-[#16140F] px-6 py-12 text-[#F5F3EE] md:flex-row md:items-center md:px-16 md:py-14 dark:bg-[#2A2822]">
          <div className="flex-1">
            <h2 className="font-display text-[clamp(2rem,1.4rem+2.4vw,3rem)] leading-none font-bold tracking-[-0.02em]">
              Got a messy problem?
            </h2>
            <p className="mt-3 text-[17px] text-[#B9B4A7]">Tell me what&rsquo;s breaking. I&rsquo;ll get back to you soon.</p>
          </div>
          <Link to="/contact" className={buttonVariants({ variant: 'primary', size: 'lg', className: 'self-start md:self-auto' })}>
            Get in touch
            <Arrow />
          </Link>
        </div>
      </section>
    </Container>
  )
}
