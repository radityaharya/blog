import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Button } from './ui/button'

export function ErrorView({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-5 py-24 text-center">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="font-mono text-sm text-muted-foreground">{error instanceof Error ? error.message : 'Unknown error'}</p>
      <Button
        variant="ink"
        size="lg"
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
