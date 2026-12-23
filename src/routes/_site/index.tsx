import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { aiUsageQuery, githubStatsQuery, nowPlayingQuery, postsQuery, projectsQuery, settingsQuery, spotifyListeningQuery, spotifyTopQuery } from '#/lib/queries'
import { AskLine } from '#/components/site/ask'
import { Hero } from '#/components/site/hero'
import { Arrow, ContactBand, Container, SectionHead, sectionGap } from '#/components/site/layout'
import { LatelySection } from '#/components/site/lately'
import { PostRow } from '#/components/site/post-row'
import { SmartLink } from '#/components/site/smart-link'
import { ProjectGrid } from '#/components/site/project-card'
import { buttonVariants } from '#/components/ui/button'
import { seo } from '#/lib/seo'

export const Route = createFileRoute('/_site/')({
  loader: async ({ context: { queryClient } }) => {
    const lately = [
      queryClient.prefetchQuery(githubStatsQuery()),
      queryClient.prefetchQuery(nowPlayingQuery()),
      queryClient.prefetchQuery(spotifyTopQuery()),
      queryClient.prefetchQuery(spotifyListeningQuery()),
      queryClient.prefetchQuery(aiUsageQuery()),
    ]
    const [settings] = await Promise.all([
      queryClient.ensureQueryData(settingsQuery()),
      queryClient.ensureQueryData(projectsQuery()),
      // On the server these must be in the HTML: streaming them in later makes React discard the page and render it
      // again. They are KV reads. In the browser, navigation doesn't wait for them.
      ...(import.meta.env.SSR ? lately : []),
    ])
    if (settings.blogEnabled) await queryClient.ensureQueryData(postsQuery())
  },
  head: () => seo({ path: '/', image: '/og/home.png' }),
  component: Home,
})

const more = 'group tap text-[15px] font-medium text-brand-text no-underline'

function Home() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: projects } = useSuspenseQuery(projectsQuery())
  const { data: posts } = useQuery({ ...postsQuery(), enabled: s.blogEnabled })
  const shown = projects.slice(0, 3)

  return (
    <Container className="pt-2 md:pt-4">
      <Hero badge={s.tagline} title={s.heroTitle} body={s.heroBody}>
        {s.heroPrimaryCta.label ? (
          <SmartLink href={s.heroPrimaryCta.href} className={buttonVariants({ variant: 'onLime', size: 'xl' })}>
            {s.heroPrimaryCta.label}
            <Arrow className="text-[#C9F25D]" />
          </SmartLink>
        ) : null}
        {s.heroSecondaryCta.label ? (
          <SmartLink href={s.heroSecondaryCta.href} className={buttonVariants({ variant: 'onLimeGhost', size: 'xl' })}>
            {s.heroSecondaryCta.label}
          </SmartLink>
        ) : null}
      </Hero>
      <AskLine className="mt-6 md:mt-8">Ask about my work, or what I’m into</AskLine>

      {shown.length ? (
        <section aria-labelledby="work-title" className={sectionGap}>
          <SectionHead id="work-title" title="Selected work">
            <Link to="/projects" className={more}>
              <span className="link-line">All projects</span>
            </Link>
          </SectionHead>
          <ProjectGrid projects={shown} priority />
        </section>
      ) : null}

      <LatelySection />

      {s.blogEnabled && posts?.length ? (
        <section aria-labelledby="writing-title" className={sectionGap}>
          <SectionHead id="writing-title" title="Writing">
            <Link to="/blog" className={more}>
              <span className="link-line">All posts</span>
            </Link>
          </SectionHead>
          <ul className="reveal-stagger border-b border-border">
            {posts.slice(0, 4).map((post) => (
              <PostRow key={post.id} post={post} />
            ))}
          </ul>
        </section>
      ) : null}

      <ContactBand />
    </Container>
  )
}
