import { createFileRoute } from '@tanstack/react-router'

const open = (res: Response) => {
  const out = new Response(res.body, res)
  out.headers.set('Access-Control-Allow-Origin', '*')
  return out
}

const handle = async ({ request }: { request: Request }) => {
  const { getAuth } = await import('#/server/better-auth')
  return open(await getAuth().handler(request))
}

const preflight = () =>
  new Response(null, {
    status: 204,
    headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': '*' },
  })

export const Route = createFileRoute('/.well-known/oauth-protected-resource/$')({
  server: { handlers: { GET: handle, HEAD: handle, OPTIONS: preflight } },
})
