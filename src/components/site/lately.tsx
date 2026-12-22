import { useQuery } from '@tanstack/react-query'
import { aiUsageQuery, githubStatsQuery, nowPlayingQuery, spotifyTopQuery } from '#/lib/queries'
import { AiUsageBlock } from './ai-usage'
import { GithubStatsBlock, GithubStatsSkeleton } from './github-stats'
import { SectionHead, sectionGap } from './layout'
import { SpotifyBlock } from './now-playing'

/** GitHub, Spotify and AI usage under one heading, each as a single card. */
export function LatelySection() {
  const gh = useQuery(githubStatsQuery())
  const track = useQuery(nowPlayingQuery())
  const top = useQuery(spotifyTopQuery())
  const ai = useQuery(aiUsageQuery())
  const pending = gh.isPending || track.isPending || top.isPending || ai.isPending
  if (!pending && !gh.data && !track.data && !top.data && !ai.data) return null

  return (
    <section aria-labelledby="lately-title" className={sectionGap}>
      <SectionHead id="lately-title" title="Lately" />
      <div className="space-y-12 md:space-y-16">
        {gh.data ? <GithubStatsBlock data={gh.data} /> : gh.isPending ? <GithubStatsSkeleton /> : null}
        <SpotifyBlock />
        <AiUsageBlock />
      </div>
    </section>
  )
}
