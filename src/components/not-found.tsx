import { Link } from '@tanstack/react-router'
import { Sticker } from './sticker'
import { buttonVariants } from './ui/button'

export function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-6 py-20 text-center">
      <Sticker name="mascot-confused" className="w-44 animate-pop-in" />
      <h1 className="text-3xl sm:text-4xl">Nothing on this channel.</h1>
      <p className="text-text-2">The page you're looking for moved, never existed, or is still a draft.</p>
      <div className="flex gap-3">
        <Link to="/" className={buttonVariants({ variant: 'primary' })}>
          Back home
        </Link>
        <Link to="/blog" className={buttonVariants()}>
          Read the blog
        </Link>
      </div>
    </section>
  )
}
