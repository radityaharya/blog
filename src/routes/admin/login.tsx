import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Eye, EyeOff, LogIn, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Sticker } from '#/components/sticker'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { errorMessage } from '#/components/admin/utils'
import { authQuery } from '#/lib/queries'
import { login } from '#/server/auth'

export const Route = createFileRoute('/admin/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Sign in · Admin' }, { name: 'robots', content: 'noindex, nofollow' }],
  }),
  component: AdminLogin,
})

function safeRedirect(raw: string | undefined) {
  if (raw && raw.startsWith('/admin') && !raw.startsWith('/admin/login')) return raw
  return '/admin'
}

function AdminLogin() {
  const { redirect } = Route.useSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: auth } = useQuery(authQuery())
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const configured = auth?.configured !== false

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

  const mutation = useMutation({
    mutationFn: (pw: string) => login({ data: { password: pw } }),
    onSuccess: (res) => {
      if (!res.ok) {
        setError('That password is not right. Try again.')
        shake()
        return
      }
      setError(null)
      queryClient.setQueryData(authQuery().queryKey, { authenticated: true, configured: true })
      void queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
      navigate({ to: safeRedirect(redirect) as '/admin', replace: true })
    },
    onError: (err) => {
      setError(errorMessage(err))
      shake()
    },
  })

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!password || mutation.isPending) return
    setError(null)
    mutation.mutate(password)
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-bg px-4 py-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-48 border-b-2 border-line bg-hero halftone"
      />
      <Link
        to="/"
        className={buttonVariants({ variant: 'default', size: 'sm', className: 'absolute top-4 left-4 z-10' })}
      >
        <ArrowLeft />
        Back to site
      </Link>

      <div className="relative z-10 w-full max-w-sm">
        <Sticker name="sticker-lock" priority tilt={-5} className="mx-auto mb-1 w-36" />
        <div
          ref={cardRef}
          className="rounded-lg border-2 border-line bg-surface p-6 text-text shadow-pop-3"
        >
          <p className="font-pixel text-xs text-accent-text">admin press</p>
          <h1 className="mt-1 font-display text-2xl leading-tight">Sign in to edit</h1>
          <p className="mt-2 text-sm text-text-2">
            Enter the admin password to manage posts, pages and media.
          </p>

          {!configured ? (
            <div role="status" className="tile-sm mt-4 flex items-start gap-2 bg-yellow p-3 text-sm font-bold">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                ADMIN_PASSWORD isn&rsquo;t configured. Add it to <code className="font-mono">.dev.vars</code> or
                your Worker secrets, then restart the server.
              </span>
            </div>
          ) : null}

          <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-password" className="text-xs font-black text-text-2">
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
                  placeholder="Your admin password"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'admin-login-error' : undefined}
                  className="h-11 pr-11"
                  disabled={mutation.isPending}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  aria-pressed={show}
                  className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-text-2 hover:bg-surface-2 hover:text-text"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error ? (
              <p
                id="admin-login-error"
                role="alert"
                className="tile-sm flex items-center gap-2 bg-red px-3 py-2 text-sm font-black"
              >
                <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!password || mutation.isPending || !configured}
            >
              <LogIn />
              {mutation.isPending ? 'Checking…' : 'Sign in'}
            </Button>
          </form>
        </div>
        <p className="mt-4 text-center font-mono text-[11px] font-bold text-text-3">
          Sessions last 30 days · cookies stay httpOnly
        </p>
      </div>
    </div>
  )
}
