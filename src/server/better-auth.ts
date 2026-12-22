// Server-only. Better Auth instance: GitHub sign-in (connected accounts only), passkeys + a password fallback.
import { APIError, betterAuth } from 'better-auth'
import { createAuthEndpoint } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { captcha, jwt } from 'better-auth/plugins'
import { mcp } from '@better-auth/mcp'
import { getAuthenticatorName, passkey } from '@better-auth/passkey'
import type { BetterAuthPlugin } from 'better-auth'
import { z } from 'zod'
import { ROOT_DOMAIN } from '#/lib/subdomain'
import { checkPassword, passwordConfigured } from './admin-password'
import { env } from './env'
import { parseUA } from './visits'

/** The origin MCP clients see. Tokens are bound to `${MCP_ORIGIN}/mcp`. */
export const MCP_ORIGIN = import.meta.env.DEV ? 'http://localhost:3000' : env.SITE_URL
export const MCP_RESOURCE = `${MCP_ORIGIN}/mcp`
export const MCP_ISSUER = `${MCP_ORIGIN}/api/auth`
export const MCP_SCOPES = ['mcp:read', 'mcp:write', 'mail:read', 'mail:write', 'mail:send']

const ADMIN_EMAIL = 'admin@radityaharya.local'
const SESSION_DAYS = 30

/** POST /api/auth/admin-password/sign-in: signs in the single owner user when the password matches. */
const adminPassword = () =>
  ({
    id: 'admin-password',
    endpoints: {
      signInAdminPassword: createAuthEndpoint(
        '/admin-password/sign-in',
        { method: 'POST', body: z.object({ password: z.string().min(1).max(500) }) },
        async (ctx) => {
          if (!(await passwordConfigured())) throw new APIError('SERVICE_UNAVAILABLE', { message: 'ADMIN_PASSWORD is not configured' })
          if (!(await checkPassword(ctx.body.password))) {
            await new Promise((r) => setTimeout(r, 400))
            return ctx.json({ ok: false as const })
          }
          const { internalAdapter } = ctx.context
          const user =
            (await internalAdapter.findUserByEmail(ADMIN_EMAIL))?.user ??
            (await internalAdapter.createUser({ email: ADMIN_EMAIL, name: 'Admin', emailVerified: true }, { method: 'admin-password' }))
          const session = await internalAdapter.createSession(user.id)
          await setSessionCookie(ctx, { session, user })
          return ctx.json({ ok: true as const })
        },
      ),
    },
  }) satisfies BetterAuthPlugin

/** A GitHub login may sign in only if that account is already connected under Settings → Connections. */
async function githubAccountAllowed(userId: string) {
  const account = await env.DB.prepare(`SELECT accountId FROM account WHERE userId = ? AND providerId = 'github'`)
    .bind(userId)
    .first<{ accountId: string }>()
  if (!account) return null
  const row = await env.DB.prepare(`SELECT 1 AS ok FROM integrations WHERE provider = 'github' AND external_id = ?`)
    .bind(account.accountId)
    .first()
  return !!row
}

function create() {
  return betterAuth({
    database: env.DB,
    secret: env.SESSION_SECRET ?? env.ADMIN_PASSWORD,
    baseURL: {
      allowedHosts: ['localhost:3000', '100.101.101.101:3000', 'v4.radityaharya.com', 'radityaharya.com'],
      protocol: import.meta.env.DEV ? 'http' : 'https',
    },
    session: { expiresIn: 60 * 60 * 24 * SESSION_DAYS },
    socialProviders:
      env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
        ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
        : {},
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const allowed = await githubAccountAllowed(session.userId)
            if (allowed === null) {
              const owner = await env.DB.prepare(`SELECT email FROM user WHERE id = ?`)
                .bind(session.userId)
                .first<{ email: string }>()
              if (owner?.email === ADMIN_EMAIL) return
            } else if (allowed) {
              return
            }
            // Not the owner: drop the user a stranger's GitHub login just created.
            await env.DB.prepare(`DELETE FROM user WHERE id = ?`).bind(session.userId).run()
            throw new APIError('FORBIDDEN', { message: 'That GitHub account is not connected to this site' })
          },
        },
      },
    },
    disabledPaths: ['/token'],
    plugins: [
      adminPassword(),
      // Same rule as the forms: on only when both keys are set. Passkey and GitHub sign-in have nothing to guess, so they skip it.
      ...(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY
        ? [captcha({ provider: 'cloudflare-turnstile', secretKey: env.TURNSTILE_SECRET_KEY, endpoints: ['/admin-password/sign-in'] })]
        : []),
      passkey({
        // Must be explicit: with several allowed hosts the plugin would fall back to "localhost". The apex covers v4. too.
        rpID: import.meta.env.DEV ? 'localhost' : ROOT_DOMAIN,
        rpName: 'Raditya Harya',
        origin: import.meta.env.DEV ? 'http://localhost:3000' : [`https://${ROOT_DOMAIN}`, `https://v4.${ROOT_DOMAIN}`],
        // Stored on the device so no username is needed, and always unlocked: it stands in for the password.
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        registration: {
          afterVerification: ({ ctx, verification }) => {
            const { browser, os } = parseUA(ctx.headers?.get('user-agent') ?? '')
            return { name: getAuthenticatorName(verification.registrationInfo?.aaguid) ?? `${browser} on ${os}` }
          },
        },
      }),
      jwt({ disableSettingJwtHeader: true, jwt: { issuer: MCP_ISSUER, audience: MCP_RESOURCE } }),
      mcp({
        loginPage: '/admin/login',
        consentPage: '/oauth/consent',
        resource: MCP_RESOURCE,
        scopes: ['openid', 'offline_access', ...MCP_SCOPES],
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: 'infer',
        clientRegistrationDefaultScopes: ['openid', 'offline_access', ...MCP_SCOPES],
        clientRegistrationAllowedScopes: ['openid', 'offline_access', ...MCP_SCOPES],
        accessTokenExpiresIn: 60 * 60,
        refreshTokenExpiresIn: 60 * 60 * 24 * 30,
      }),
      tanstackStartCookies(),
    ],
  })
}

let instance: ReturnType<typeof create> | undefined
export const getAuth = () => (instance ??= create())
