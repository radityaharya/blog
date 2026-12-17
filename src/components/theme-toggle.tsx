import { Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from './ui/button'

type Mode = 'light' | 'dark' | 'system'
const ORDER: Mode[] = ['system', 'light', 'dark']
const ICON = { light: Sun, dark: Moon, system: Monitor }

function apply(mode: Mode) {
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const el = document.documentElement
  el.dataset.theme = dark ? 'dark' : 'light'
  el.dataset.themeMode = mode
}

export function ThemeToggle() {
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
      aria-label={`Theme: ${mode}`}
      title={`Theme: ${mode}`}
      onClick={() => {
        const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]!
        localStorage.setItem('theme', next)
        const run = () => apply(next)
        document.startViewTransition ? document.startViewTransition(run) : run()
        setMode(next)
      }}
    >
      <Icon />
    </Button>
  )
}
