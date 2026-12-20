// Server-only: shared OAuth start/callback handlers for the admin "connect" buttons.
import { env } from './env'
import { connectGithub, githubAuthorizeUrl } from './github'
import { readSessionFromRequest } from './session'
import { connectSpotify, spotifyAuthorizeUrl } from './spotify'

export type Provider = 'github' | 'spotify'

const STATE_COOKIE = 'rh_oauth_state'
const ADMIN_SETTINGS = '/admin/settings'

const redirectUri = (request: Request, provider: Provider) =>
  `${new URL(request.url).origin}/api/auth/${provider}/callback`

function back(request: Request, params: Record<string, string>, clearState = true) {
  const url = new URL(ADMIN_SETTINGS, request.url)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const headers = new Headers({ Location: url.toString() })
  if (clearState) headers.append('Set-Cookie', `${STATE_COOKIE}=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax`)
  return new Response(null, { status: 302, headers })
}

const configured = (provider: Provider) =>
  provider === 'github'
    ? !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET)
    : !!(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET)

export async function oauthStart(request: Request, provider: Provider) {
  if (!(await readSessionFromRequest(request))) return new Response(null, { status: 302, headers: { Location: '/admin/login' } })
  if (!configured(provider)) return back(request, { connect_error: `${provider} client credentials are not set` }, false)

  const state = crypto.randomUUID()
  const target =
    provider === 'github'
      ? githubAuthorizeUrl(redirectUri(request, provider), state)
      : spotifyAuthorizeUrl(redirectUri(request, provider), state)
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      'Set-Cookie': `${STATE_COOKIE}=${state}; Path=/api/auth; Max-Age=600; HttpOnly; SameSite=Lax${secure}`,
    },
  })
}

export async function oauthCallback(request: Request, provider: Provider) {
  if (!(await readSessionFromRequest(request))) return new Response(null, { status: 302, headers: { Location: '/admin/login' } })
  const url = new URL(request.url)
  const expected = (request.headers.get('cookie') ?? '')
    .split(/;\s*/)
    .find((c) => c.startsWith(`${STATE_COOKIE}=`))
    ?.slice(STATE_COOKIE.length + 1)
  const denied = url.searchParams.get('error')
  const code = url.searchParams.get('code')
  if (denied) return back(request, { connect_error: `${provider}: ${denied}` })
  if (!code || !expected || expected !== url.searchParams.get('state'))
    return back(request, { connect_error: 'Sign-in expired. Try connecting again.' })
  try {
    const login =
      provider === 'github'
        ? await connectGithub(code, redirectUri(request, provider))
        : await connectSpotify(code, redirectUri(request, provider))
    return back(request, { connected: `${provider}:${login}` })
  } catch (err) {
    return back(request, { connect_error: err instanceof Error ? err.message : 'Could not connect' })
  }
}
