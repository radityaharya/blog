import { createFileRoute } from '@tanstack/react-router'

const handle = async ({ request }: { request: Request }) => {
  const { getAuth } = await import('#/server/better-auth')
  return getAuth().handler(request)
}

export const Route = createFileRoute('/.well-known/oauth-protected-resource/$')({
  server: { handlers: { GET: handle, HEAD: handle } },
})
