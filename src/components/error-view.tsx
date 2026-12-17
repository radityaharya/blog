import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Sticker } from './sticker'
import { Button } from './ui/button'

export function ErrorView({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-5 py-20 text-center">
      <Sticker name="mascot-confused" className="w-40" />
      <h1 className="text-3xl">Something broke.</h1>
      <p className="font-mono text-sm text-text-2">{error instanceof Error ? error.message : 'Unknown error'}</p>
      <Button
        variant="primary"
        onClick={() => {
          reset()
          router.invalidate()
        }}
      >
        Try again
      </Button>
    </section>
  )
}
