import { createFileRoute } from '@tanstack/react-router'

// Better Auth catch-all. The static /api/auth/{github,spotify}/* connect routes win over this splat.
const handle = async ({ request }: { request: Request }) => {
  const { getAuth } = await import('#/server/better-auth')
  return getAuth().handler(request)
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
