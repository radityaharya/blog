import { createFileRoute } from '@tanstack/react-router'

const handle = async ({ request }: { request: Request }) => {
  const { getAuth } = await import('#/server/better-auth')
  const { oauthProviderAuthServerMetadata } = await import('@better-auth/oauth-provider')
  return oauthProviderAuthServerMetadata(getAuth() as never, { headers: { 'Access-Control-Allow-Origin': '*' } })(request)
}

const preflight = () =>
  new Response(null, {
    status: 204,
    headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': '*' },
  })

export const Route = createFileRoute('/.well-known/oauth-authorization-server/$')({
  server: { handlers: { GET: handle, OPTIONS: preflight } },
})
