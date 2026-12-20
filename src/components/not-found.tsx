import { Link } from '@tanstack/react-router'
import { buttonVariants } from './ui/button'

export function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-5 py-24 text-center">
      <img src="/brand/mark-lime.svg" alt="" width={48} height={48} className="size-12" />
      <h1 className="text-4xl">Page not found</h1>
      <p className="text-muted-foreground">It moved, never existed, or is still a draft.</p>
      <Link to="/" className={buttonVariants({ variant: 'ink', size: 'lg' })}>
        Back home
      </Link>
    </section>
  )
}
