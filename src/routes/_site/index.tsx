import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { githubStatsQuery, nowPlayingQuery, postsQuery, projectsQuery, settingsQuery } from '#/lib/queries'
import { GithubStatsSection } from '#/components/site/github-stats'
import { Hero } from '#/components/site/hero'
import { NowPlayingCard } from '#/components/site/now-playing'
import { PostRow } from '#/components/site/post-row'
import { ProjectCard } from '#/components/site/project-card'
import { buttonVariants } from '#/components/ui/button'

export const Route = createFileRoute('/_site/')({
  loader: async ({ context: { queryClient } }) => {
    const settings = await queryClient.ensureQueryData(settingsQuery())
    // Non-critical: start these now, don't block the first paint on them.
    void queryClient.prefetchQuery(githubStatsQuery())
    void queryClient.prefetchQuery(nowPlayingQuery())
    await queryClient.ensureQueryData(projectsQuery())
    if (settings.blogEnabled) await queryClient.ensureQueryData(postsQuery())
  },
  component: Home,
})

function SectionHead({ title, to, label }: { title: string; to: string; label: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h2 className="font-display text-[32px] leading-[1.15] font-bold tracking-[-0.02em]">{title}</h2>
      <Link to={to} className="inline-flex items-center gap-1 text-sm font-medium text-brand-text no-underline hover:underline">
        {label} <ArrowRight className="size-3.5" />
      </Link>
    </div>
  )
}

function Home() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: projects } = useSuspenseQuery(projectsQuery())
  const { data: posts } = useQuery({ ...postsQuery(), enabled: s.blogEnabled })
  const githubBase =
    s.socials.find((l) => /github\.com/i.test(l.href))?.href.replace(/\/+$/, '') ?? 'https://github.com/radityaharya'
  const shown = projects.slice(0, 6)

  return (
    <>
      <Hero badge={s.tagline} title={s.heroTitle} body={s.heroBody}>
        <Link to="/projects" className={buttonVariants({ variant: 'ink', size: 'lg' })}>
          See projects
        </Link>
        <a href={`mailto:${s.email}`} className={buttonVariants({ variant: 'ghost', size: 'lg', className: 'hover:bg-black/10' })}>
          Say hello
        </a>
      </Hero>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 empty:hidden">
          {s.now.trim() ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Right now</p>
              <p className="mt-1 text-[15px] leading-6">{s.now}</p>
            </div>
          ) : null}
          <NowPlayingCard />
        </div>

      {shown.length ? (
        <section aria-labelledby="projects-title" className="mt-24 sm:mt-28">
          <SectionHead title="Projects" to="/projects" label="All projects" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => (
              <ProjectCard key={p.id} project={p} githubBase={githubBase} />
            ))}
          </div>
        </section>
      ) : null}

      <GithubStatsSection />

      {s.blogEnabled && posts?.length ? (
        <section aria-labelledby="writing-title" className="mt-24 sm:mt-28">
          <SectionHead title="Writing" to="/blog" label="All writing" />
          <ul className="overflow-hidden rounded-xl border border-border bg-card">
            {posts.slice(0, 5).map((post, i) => (
              <PostRow key={post.id} post={post} className={i > 0 ? 'border-t' : undefined} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}
