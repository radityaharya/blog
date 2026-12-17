import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { postsQuery, settingsQuery } from '#/lib/queries'
import { Sticker } from '#/components/sticker'

// PLACEHOLDER — the home page is owned by the "public site" delegate.
export const Route = createFileRoute('/_site/')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(postsQuery()),
  component: Home,
})

function Home() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: posts } = useSuspenseQuery(postsQuery())
  return (
    <section className="py-10">
      <div className="panel relative overflow-hidden !border-[3px] bg-hero p-8 halftone">
        <Sticker name="mascot" priority className="float-right w-40" />
        <h1 className="max-w-xl text-4xl">{s.heroTitle}</h1>
        <p className="mt-4 max-w-xl">{s.heroBody}</p>
      </div>
      <ul className="mt-10 space-y-2">
        {posts.map((p) => (
          <li key={p.id}>{p.title}</li>
        ))}
      </ul>
    </section>
  )
}
