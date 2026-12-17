import type { QueryClient } from '@tanstack/react-query'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import appCss from '../styles.css?url'

// Runs before paint: resolve stored theme (light | dark | system) onto <html data-theme>.
const THEME_SCRIPT = `(()=>{try{var m=localStorage.getItem('theme')||'system';var d=m==='dark'||(m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.themeMode=m}catch(e){}})()`

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: 'Raditya Harya' },
      {
        name: 'description',
        content: 'Raditya Harya: software engineer from Indonesia, writing about the web, self-hosting and automation.',
      },
      { name: 'theme-color', content: '#fff8ee', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#1d1729', media: '(prefers-color-scheme: dark)' },
      { property: 'og:site_name', content: 'Raditya Harya' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon-32.png', sizes: '32x32' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'alternate', type: 'application/rss+xml', title: 'Raditya Harya', href: '/rss.xml' },
      { rel: 'preload', href: '/stickers/mascot.webp', as: 'image', type: 'image/webp' },
    ],
  }),
  shellComponent: RootDocument,
  component: Outlet,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="min-h-dvh">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
