import { useQuery } from '@tanstack/react-query'
import { githubStatsQuery, nowPlayingQuery, spotifyTopQuery } from '#/lib/queries'
import { GithubStatsBlock, GithubStatsSkeleton } from './github-stats'
import { SectionHead, sectionGap } from './layout'
import { SpotifyBlock } from './now-playing'

/** GitHub and Spotify under one heading, each as a single card. */
export function LatelySection() {
  const gh = useQuery(githubStatsQuery())
  const track = useQuery(nowPlayingQuery())
  const top = useQuery(spotifyTopQuery())
  const pending = gh.isPending || track.isPending || top.isPending
  if (!pending && !gh.data && !track.data && !top.data) return null

  return (
    <section aria-labelledby="lately-title" className={sectionGap}>
      <SectionHead id="lately-title" title="Lately" />
      <div className="space-y-12 md:space-y-16">
        {gh.data ? <GithubStatsBlock data={gh.data} /> : gh.isPending ? <GithubStatsSkeleton /> : null}
        <SpotifyBlock />
      </div>
    </section>
  )
}
