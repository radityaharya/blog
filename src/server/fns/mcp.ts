import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { env } from '../env'

export interface McpClientRow {
  clientId: string
  name: string | null
  redirectUris: string[]
  createdAt: string | null
  consents: number
  lastUsed: string | null
}

export interface McpAdminState {
  resource: string
  issuer: string
  metadataUrl: string
  origins: string[]
  clients: McpClientRow[]
}

function parseList(value: string | null): string[] {
  if (!value) return []
  try {
    const v = JSON.parse(value)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

async function mcpState(): Promise<McpAdminState> {
  const [{ readMcpOrigins }, { MCP_ISSUER, MCP_ORIGIN, MCP_RESOURCE }] = await Promise.all([
    import('../cors'),
    import('../better-auth'),
  ])
  const rows = await env.DB.prepare(
    `SELECT c.clientId, c.name, c.redirectUris, c.createdAt,
            (SELECT count(*) FROM oauthConsent o WHERE o.clientId = c.clientId) AS consents,
            (SELECT max(t.createdAt) FROM oauthAccessToken t WHERE t.clientId = c.clientId) AS lastUsed
       FROM oauthClient c ORDER BY c.createdAt DESC LIMIT 200`,
  ).all<{
    clientId: string
    name: string | null
    redirectUris: string | null
    createdAt: string | null
    consents: number
    lastUsed: string | null
  }>()
  return {
    resource: MCP_RESOURCE,
    issuer: MCP_ISSUER,
    metadataUrl: `${MCP_ORIGIN}/.well-known/oauth-protected-resource/mcp`,
    origins: await readMcpOrigins(),
    clients: rows.results.map((r) => ({ ...r, redirectUris: parseList(r.redirectUris) })),
  }
}

export const adminMcpState = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(mcpState)

const origin = z
  .string()
  .trim()
  .max(200)
  .transform((value, ctx) => {
    try {
      const url = new URL(value)
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol')
      return url.origin
    } catch {
      ctx.addIssue({ code: 'custom', message: `"${value}" is not a valid origin like https://hm.radityaharya.com` })
      return z.NEVER
    }
  })

export const adminSaveMcpOrigins = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ origins: z.array(origin).max(30) }))
  .handler(async ({ data }) => {
    const { writeMcpOrigins } = await import('../cors')
    const origins = [...new Set(data.origins)]
    await writeMcpOrigins(origins)
    return { origins }
  })

export const adminDeleteMcpClient = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ clientId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const id = data.clientId
    await env.DB.batch([
      env.DB.prepare('DELETE FROM oauthAccessToken WHERE clientId = ?').bind(id),
      env.DB.prepare('DELETE FROM oauthRefreshToken WHERE clientId = ?').bind(id),
      env.DB.prepare('DELETE FROM oauthConsent WHERE clientId = ?').bind(id),
      env.DB.prepare('DELETE FROM oauthClientResource WHERE clientId = ?').bind(id),
      env.DB.prepare('DELETE FROM oauthClient WHERE clientId = ?').bind(id),
    ])
    return { ok: true }
  })
