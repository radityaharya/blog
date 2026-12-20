// Server-only. CORS for browser-based MCP clients, driven by the origin list under Admin → MCP.
import { env } from './env'

const MCP_KEY = 'mcp'
const ALLOW_HEADERS = 'authorization, content-type, mcp-protocol-version, mcp-session-id, dpop'

export async function readMcpOrigins(): Promise<string[]> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(MCP_KEY).first<string>('value')
  if (!row) return []
  try {
    const parsed = JSON.parse(row) as { origins?: unknown }
    return Array.isArray(parsed.origins) ? parsed.origins.filter((o): o is string => typeof o === 'string') : []
  } catch {
    return []
  }
}

export async function writeMcpOrigins(origins: string[]) {
  await env.DB.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  )
    .bind(MCP_KEY, JSON.stringify({ origins }))
    .run()
}

/** The request's Origin when it is cross-origin and on the list, otherwise null. */
async function allowedOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin === new URL(request.url).origin) return null
  return (await readMcpOrigins()).includes(origin) ? origin : null
}

export async function corsPreflight(request: Request) {
  const origin = await allowedOrigin(request)
  const headers = new Headers({ Vary: 'Origin' })
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', request.headers.get('access-control-request-headers') ?? ALLOW_HEADERS)
    headers.set('Access-Control-Max-Age', '600')
  }
  return new Response(null, { status: 204, headers })
}

export async function withCors(request: Request, response: Response) {
  const origin = await allowedOrigin(request)
  if (!origin) return response
  const out = new Response(response.body, response)
  out.headers.set('Access-Control-Allow-Origin', origin)
  out.headers.set('Access-Control-Expose-Headers', 'www-authenticate, mcp-session-id')
  out.headers.append('Vary', 'Origin')
  return out
}
