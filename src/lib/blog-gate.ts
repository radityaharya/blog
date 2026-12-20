import { notFound } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { settingsQuery } from './queries'

/** Use as `beforeLoad` on blog routes: 404s while the blog toggle is off. */
export async function requireBlog({ context }: { context: { queryClient: QueryClient } }) {
  const settings = await context.queryClient.ensureQueryData(settingsQuery())
  if (!settings.blogEnabled) throw notFound()
}
