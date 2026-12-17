import { env as cfEnv } from 'cloudflare:workers'

export type AppEnv = Cloudflare.Env & {
  ADMIN_PASSWORD?: string
  SESSION_SECRET?: string
  GITHUB_ACCESS_TOKEN?: string
}

/** Cloudflare bindings + secrets. Server-only. */
export const env = cfEnv as AppEnv
