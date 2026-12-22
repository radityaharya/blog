import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, LogIn, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { labelClass } from '#/components/admin/kit'
import { errorMessage } from '#/components/admin/utils'
import { authClient } from '#/lib/auth-client'
import { useTurnstile } from '#/components/site/turnstile'
import { authQuery, turnstileQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/login')({
  // Spread the raw search first: an OAuth authorization request arrives here with signed params
  // (client_id, sig, exp…) that must stay in the URL for the sign-in to resume it.
  validateSearch: (search: Record<string, unknown>): { redirect?: string; error?: string; error_description?: string } => ({
    ...search,
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    error: typeof search.error === 'string' ? search.error : undefined,
    error_description: typeof search.error_description === 'string' ? search.error_description : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Sign in · Admin' }, { name: 'robots', content: 'noindex, nofollow' }],
  }),
  loader: ({ context: { queryClient } }) => queryClient.prefetchQuery(turnstileQuery()),
  component: AdminLogin,
})

function safeRedirect(raw: string | undefined) {
  if (raw && raw.startsWith('/admin') && !raw.startsWith('/admin/login')) return raw
  return '/admin'
}

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-current">
      <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.07-2.7-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}

function AdminLogin() {
  const { redirect, error: oauthError, error_description: oauthDescription } = Route.useSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: auth } = useQuery(authQuery())
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Signed in, next page still loading: keep the form busy until it is replaced.
  const [entering, setEntering] = useState(false)
  const ts = useTurnstile('login')
  const cardRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const configured = auth?.configured !== false
  const githubReady = !!auth?.github
  const passkeyReady = !!auth?.passkey
  const shownError = error ?? (oauthError ? (oauthDescription ?? 'GitHub sign-in failed. Try again.') : null)

  function signInWithGithub() {
    void authClient.signIn.social({ provider: 'github', callbackURL: safeRedirect(redirect), errorCallbackURL: '/admin/login' })
  }

  useEffect(() => {
    if (auth?.authenticated) {
      navigate({ to: safeRedirect(redirect) as '/admin', replace: true })
    }
  }, [auth?.authenticated, navigate, redirect])

  function shake() {
    const el = cardRef.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.animate(
      [
        { translate: '0 0' },
        { translate: '-7px 0' },
        { translate: '6px 0' },
        { translate: '-4px 0' },
        { translate: '3px 0' },
        { translate: '0 0' },
      ],
      { duration: 360, easing: 'ease-in-out' },
    )
    inputRef.current?.select()
  }

  /** Signed in: resume an MCP/OAuth authorization if one brought us here, otherwise open the admin. */
  function enter(res: { redirect?: boolean; url?: string }) {
    setEntering(true)
    if (res.redirect && res.url) {
      window.location.href = res.url
      return
    }
    setError(null)
    queryClient.setQueryData(authQuery().queryKey, (prev) => ({ configured: true, github: false, passkey: false, ...prev, authenticated: true }))
    void queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
    navigate({ to: safeRedirect(redirect) as '/admin', replace: true })
  }

  const mutation = useMutation({
    // Through the auth client so an in-flight MCP/OAuth authorization (signed query in the URL) resumes.
    mutationFn: async (pw: string) => {
      const token = ts.enabled ? await ts.getToken() : null
      if (ts.enabled && !token) throw new Error('Could not verify you are human. Reload the page, or use another way to sign in.')
      const res = await authClient.$fetch<{ ok?: boolean; redirect?: boolean; url?: string }>('/admin-password/sign-in', {
        method: 'POST',
        body: { password: pw },
        headers: token ? { 'x-captcha-response': token } : undefined,
      })
      if (res.error) throw new Error(res.error.message || 'Sign-in failed')
      return res.data ?? {}
    },
    onSuccess: (res) => {
      if (!res.ok && !res.redirect) {
        setError('That password is not right. Try again.')
        shake()
        return
      }
      enter(res)
    },
    onError: (err) => {
      setError(errorMessage(err))
      shake()
    },
    onSettled: () => ts.reset(),
  })

  const busy = mutation.isPending || entering

  const passkey = useMutation({
    mutationFn: () => authClient.signIn.passkey(),
    onMutate: () => setError(null),
    onSuccess: ({ data, error: failed }) => {
      if (!failed) return enter((data ?? {}) as { redirect?: boolean; url?: string })
      const code = 'code' in failed ? failed.code : undefined
      if (code === 'PASSKEY_NOT_FOUND') setError('That passkey was removed from this site. Use another way to sign in.')
      // Closing the browser's prompt is a choice, not a failure.
      else if (code !== 'AUTH_CANCELLED' && code !== 'ERROR_CEREMONY_ABORTED' && code !== 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY')
        setError(failed.message || 'Passkey sign-in failed. Try again.')
    },
    onError: (err) => setError(errorMessage(err)),
  })

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!password || busy) return
    setError(null)
    mutation.mutate(password)
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-20">
      <Link
        to="/"
        className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'absolute top-4 left-4' })}
      >
        <ArrowLeft />
        Back to site
      </Link>

      <div className="w-full max-w-sm">
        <div
          ref={cardRef}
          className="surface p-6 sm:p-8"
        >
          <img src="/brand/mark-lime.svg" alt="" width={40} height={40} className="size-10" />
          <h1 className="type-title mt-5">Sign in to edit</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            For the owner of this site.
          </p>

          {!configured ? (
            <div role="status" className="mt-4 flex items-start gap-2 rounded-md bg-warning-soft p-3 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                ADMIN_PASSWORD isn&rsquo;t configured. Add it to <code className="font-mono">.dev.vars</code> or
                your Worker secrets, then restart the server.
              </span>
            </div>
          ) : null}

          <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-password" className={labelClass}>
                Password
              </label>
              <div className="relative">
                <Input
                  ref={inputRef}
                  id="admin-password"
                  name="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError(null)
                  }}
                  aria-invalid={shownError ? true : undefined}
                  aria-describedby={shownError ? 'admin-login-error' : undefined}
                  className="h-11 pr-11"
                  disabled={busy}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  aria-pressed={show}
                  className="absolute top-1/2 right-1 grid size-9 touch:right-0 touch:size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:text-foreground"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {shownError ? (
              <p
                id="admin-login-error"
                role="alert"
                className="flex items-center gap-2 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive-text"
              >
                <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                {shownError}
              </p>
            ) : null}

            <div ref={ts.box} className="empty:hidden" />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!password || busy || !configured}
            >
              {busy ? <Loader2 className="animate-spin" /> : <LogIn />}
              Sign in
            </Button>
          </form>

          {githubReady || passkeyReady ? (
            <>
              <div className="my-5 flex items-center gap-3 text-[13px] text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                or
                <span className="h-px flex-1 bg-border" />
              </div>
              <div className="flex flex-col gap-2">
                {passkeyReady ? (
                  <Button type="button" variant="default" size="lg" className="w-full" disabled={passkey.isPending || busy} onClick={() => passkey.mutate()}>
                    {passkey.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
                    Sign in with a passkey
                  </Button>
                ) : null}
                {githubReady ? (
                  <Button type="button" variant="default" size="lg" className="w-full" disabled={busy} onClick={signInWithGithub}>
                    <GithubMark />
                    Sign in with GitHub
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
