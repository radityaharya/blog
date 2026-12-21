import { env as cfEnv } from 'cloudflare:workers'

export type AppEnv = Cloudflare.Env & {
  ADMIN_PASSWORD?: string
  SESSION_SECRET?: string
  /** Optional personal access token: used for stats only until a GitHub account is connected. */
  GITHUB_ACCESS_TOKEN?: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  /** Workers Scripts Edit + Zone Read. Attaches page subdomains to the Worker. */
  CLOUDFLARE_API_TOKEN?: string
  /** Cloudflare Turnstile. The form check turns on once both are set. */
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
  SPOTIFY_CLIENT_ID?: string
  SPOTIFY_CLIENT_SECRET?: string
}

/** Cloudflare bindings + secrets. Server-only. */
export const env = cfEnv as AppEnv
