/** Shared by the router (client + server) and the admin: which hostnames are page subdomains. */
export const ROOT_DOMAIN = 'radityaharya.com'

/** Hostnames that belong to the site itself or to other services and can never be a page subdomain. */
export const RESERVED_SUBDOMAINS = new Set([
  'www',
  'v4',
  'api',
  'admin',
  'app',
  'mail',
  'smtp',
  'imap',
  'pop',
  'ftp',
  'ns1',
  'ns2',
  'cdn',
  'static',
  'assets',
  'media',
  'dev',
  'staging',
  'test',
  'hm',
  'auth',
  'mcp',
])

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function isValidSubdomain(value: string): boolean {
  return LABEL.test(value) && !RESERVED_SUBDOMAINS.has(value)
}

/** Clean user input into a DNS label candidate (lowercase, hyphens). Does not check reserved names. */
export function cleanSubdomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(new RegExp(`\\.${ROOT_DOMAIN.replace('.', '\\.')}.*$`), '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** `vaulty.radityaharya.com` -> `vaulty`; apex, reserved and foreign hosts -> null. */
export function subdomainFromHost(hostname: string): string | null {
  const host = hostname.toLowerCase()
  const suffix = `.${ROOT_DOMAIN}`
  if (!host.endsWith(suffix)) return null
  const label = host.slice(0, -suffix.length)
  return isValidSubdomain(label) ? label : null
}
