import { Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from './ui/button'

type Mode = 'light' | 'dark' | 'system'
const ICON = { light: Sun, dark: Moon, system: Monitor }

function apply(mode: Mode) {
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const el = document.documentElement
  el.dataset.theme = dark ? 'dark' : 'light'
  el.dataset.themeMode = mode
}

/** From "system", go to the opposite of what is showing, then the other one, then back to system. */
function nextMode(mode: Mode): Mode {
  const system: Mode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  const opposite: Mode = system === 'dark' ? 'light' : 'dark'
  return mode === 'system' ? opposite : mode === opposite ? system : 'system'
}

export function ThemeToggle({ className }: { className?: string }) {
  const [mode, setMode] = useState<Mode>('system')

  useEffect(() => {
    setMode((document.documentElement.dataset.themeMode as Mode) || 'system')
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => localStorage.getItem('theme') === 'system' && apply('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const Icon = ICON[mode]
  return (
    <Button
      size="icon"
      className={className}
      aria-label={`Theme: ${mode}`}
      title={`Theme: ${mode}`}
      onClick={() => {
        const next = nextMode(mode)
        localStorage.setItem('theme', next)
        const run = () => apply(next)
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches
        if (still || !('startViewTransition' in document)) run()
        else document.startViewTransition(run)
        setMode(next)
      }}
    >
      <Icon />
    </Button>
  )
}
