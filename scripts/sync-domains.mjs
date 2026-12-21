// `wrangler deploy` replaces the Worker's Custom Domains with the ones in wrangler.jsonc, which detaches
// page subdomains attached through the API. Run after every deploy to re-attach them from D1.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const ACCOUNT = '0fffdd5ae60c82513aef60bca6ee5b57'
const WORKER = 'radityaharya-v4'
const ZONE_NAME = 'radityaharya.com'
const API = 'https://api.cloudflare.com/client/v4'

let token = process.env.CLOUDFLARE_API_TOKEN
if (!token) {
  try {
    token = readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(/^CLOUDFLARE_API_TOKEN=(.*)$/m)?.[1]?.replace(/^["']|["']$/g, '')
  } catch {}
}
if (!token) {
  console.log('sync-domains: no CLOUDFLARE_API_TOKEN, skipping')
  process.exit(0)
}

const out = execFileSync(
  'bunx',
  ['wrangler', 'd1', 'execute', 'BLOG_DB', '--remote', '--json', '--command', 'SELECT subdomain FROM pages WHERE subdomain IS NOT NULL'],
  { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
)
const subdomains = JSON.parse(out)[0].results.map((r) => r.subdomain)
if (!subdomains.length) {
  console.log('sync-domains: no page subdomains')
  process.exit(0)
}

const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
const call = async (path, init) => {
  const res = await fetch(`${API}${path}`, { ...init, headers })
  const json = await res.json()
  if (!json.success) throw new Error(json.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`)
  return json.result
}

const zone = (await call(`/zones?name=${ZONE_NAME}`))[0]
for (const sub of subdomains) {
  const hostname = `${sub}.${ZONE_NAME}`
  try {
    await call(`/accounts/${ACCOUNT}/workers/domains`, {
      method: 'PUT',
      body: JSON.stringify({ hostname, service: WORKER, zone_id: zone.id, zone_name: ZONE_NAME, enabled: true, previews_enabled: false }),
    })
    console.log(`sync-domains: attached ${hostname}`)
  } catch (err) {
    console.error(`sync-domains: ${hostname} failed: ${err.message}`)
    process.exitCode = 1
  }
}
