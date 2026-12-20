import { useQuery } from '@tanstack/react-query'
import { githubStatsQuery, nowPlayingQuery, spotifyTopQuery } from '#/lib/queries'
import { GithubStatsBlock } from './github-stats'
import { SectionHead, sectionGap } from './layout'
import { SpotifyBlock } from './now-playing'

/** GitHub and Spotify under one heading: both are "what I've been up to" and share one rhythm. */
export function LatelySection({ eyebrow }: { eyebrow?: string }) {
  const { data: gh } = useQuery(githubStatsQuery())
  const { data: track } = useQuery(nowPlayingQuery())
  const { data: top } = useQuery(spotifyTopQuery())
  if (!gh && !track && !top) return null

  return (
    <section aria-labelledby="lately-title" className={sectionGap}>
      <SectionHead id="lately-title" title="Lately" eyebrow={eyebrow} />
      <div className="space-y-12 md:space-y-16">
        {gh ? <GithubStatsBlock data={gh} /> : null}
        <SpotifyBlock />
      </div>
    </section>
  )
}
