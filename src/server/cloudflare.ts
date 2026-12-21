import { ROOT_DOMAIN } from '#/lib/subdomain'
import { env } from './env'

const API = 'https://api.cloudflare.com/client/v4'
const WORKER_NAME = 'radityaharya-v4'
const ACCOUNT_ID = '0fffdd5ae60c82513aef60bca6ee5b57'

export interface DomainResult {
  state: 'attached' | 'detached' | 'unchanged' | 'unconfigured' | 'error'
  message?: string
}

interface CfEnvelope<T> {
  success: boolean
  errors?: { code: number; message: string }[]
  result: T
}

interface WorkerDomain {
  id: string
  hostname: string
  service: string
}

export const cloudflareConfigured = () => !!env.CLOUDFLARE_API_TOKEN

async function cf<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json', ...init.headers },
  })
  if (res.status === 204) return undefined as T
  const json = (await res.json().catch(() => null)) as CfEnvelope<T> | null
  if (!res.ok || !json?.success) {
    const detail = json?.errors?.map((e) => `${e.message} (${e.code})`).join('; ')
    throw new Error(detail || `Cloudflare API returned ${res.status}`)
  }
  return json.result
}

let zoneId: string | undefined
async function getZoneId() {
  if (zoneId) return zoneId
  const zones = await cf<{ id: string }[]>(`/zones?name=${ROOT_DOMAIN}`)
  if (!zones[0]) throw new Error(`Zone ${ROOT_DOMAIN} not found. The token needs Zone Read on it.`)
  zoneId = zones[0].id
  return zoneId
}

const hostOf = (subdomain: string) => `${subdomain}.${ROOT_DOMAIN}`

async function findDomain(hostname: string) {
  const list = await cf<WorkerDomain[]>(`/accounts/${ACCOUNT_ID}/workers/domains?hostname=${encodeURIComponent(hostname)}`)
  return list.find((d) => d.hostname === hostname) ?? null
}

/** Whether the subdomain is currently attached to this Worker. */
export async function subdomainStatus(subdomain: string): Promise<DomainResult & { attached: boolean }> {
  if (!cloudflareConfigured()) return { state: 'unconfigured', attached: false, message: 'CLOUDFLARE_API_TOKEN is not set.' }
  try {
    const domain = await findDomain(hostOf(subdomain))
    if (!domain) return { state: 'unchanged', attached: false }
    if (domain.service !== WORKER_NAME) {
      return { state: 'error', attached: false, message: `${hostOf(subdomain)} is attached to another Worker (${domain.service}).` }
    }
    return { state: 'attached', attached: true }
  } catch (err) {
    return { state: 'error', attached: false, message: err instanceof Error ? err.message : String(err) }
  }
}

/** Attach `<subdomain>.radityaharya.com` to this Worker. Cloudflare creates the DNS record and certificate. */
export async function attachSubdomain(subdomain: string): Promise<DomainResult> {
  if (!cloudflareConfigured()) return { state: 'unconfigured', message: 'CLOUDFLARE_API_TOKEN is not set, so the hostname was not attached.' }
  try {
    await cf(`/accounts/${ACCOUNT_ID}/workers/domains`, {
      method: 'PUT',
      body: JSON.stringify({
        hostname: hostOf(subdomain),
        service: WORKER_NAME,
        zone_id: await getZoneId(),
        zone_name: ROOT_DOMAIN,
        enabled: true,
        previews_enabled: false,
      }),
    })
    return { state: 'attached' }
  } catch (err) {
    return { state: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}

/** Detach the hostname, but only if it points at this Worker. */
export async function detachSubdomain(subdomain: string): Promise<DomainResult> {
  if (!cloudflareConfigured()) return { state: 'unconfigured', message: 'CLOUDFLARE_API_TOKEN is not set, so the hostname was not detached.' }
  try {
    const domain = await findDomain(hostOf(subdomain))
    if (!domain || domain.service !== WORKER_NAME) return { state: 'unchanged' }
    await cf(`/accounts/${ACCOUNT_ID}/workers/domains/${domain.id}`, { method: 'DELETE' })
    return { state: 'detached' }
  } catch (err) {
    return { state: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}
