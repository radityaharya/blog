import type { QueryClient } from '@tanstack/react-query'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import appCss from '../styles.css?url'
import delaWoff2 from '@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2?url'
import zenWoff2 from '@fontsource/zen-kaku-gothic-new/files/zen-kaku-gothic-new-latin-500-normal.woff2?url'
import {
  DEFAULT_OG_IMAGE,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  SITE_DESCRIPTION,
  SITE_NAME,
  absoluteUrl,
  formatTitle,
  personJsonLd,
  websiteJsonLd
} from '#/lib/seo'

// Runs before paint: resolve stored theme (light | dark | system) onto <html data-theme>.
const THEME_SCRIPT = `(()=>{try{var m=localStorage.getItem('theme')||'system';var d=m==='dark'||(m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.themeMode=m}catch(e){}})()`

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => {
    const title = formatTitle()
    const image = absoluteUrl(DEFAULT_OG_IMAGE)
    const imageAlt = `${SITE_NAME} — software engineer`
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { title },
        { name: 'description', content: SITE_DESCRIPTION },
        { name: 'theme-color', content: '#fff8ee', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#1d1729', media: '(prefers-color-scheme: dark)' },
        // Site-wide defaults: route-level `seo()` entries override these by name/property.
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: SITE_NAME },
        { property: 'og:title', content: title },
        { property: 'og:description', content: SITE_DESCRIPTION },
        { property: 'og:image', content: image },
        { property: 'og:image:width', content: String(OG_IMAGE_WIDTH) },
        { property: 'og:image:height', content: String(OG_IMAGE_HEIGHT) },
        { property: 'og:image:alt', content: imageAlt },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: SITE_DESCRIPTION },
        { name: 'twitter:image', content: image },
        { name: 'twitter:image:alt', content: imageAlt }
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'icon', href: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
        { rel: 'alternate', type: 'application/rss+xml', title: SITE_NAME, href: '/rss.xml' },
        { rel: 'preload', href: '/stickers/mascot.webp', as: 'image', type: 'image/webp' },
        { rel: 'preload', href: delaWoff2, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
        { rel: 'preload', href: zenWoff2, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' }
      ],
      scripts: [
        // Resolve the stored theme before first paint (no flash of wrong theme).
        { children: THEME_SCRIPT },
        // Site-wide Person + WebSite structured data.
        { type: 'application/ld+json', children: JSON.stringify(personJsonLd()) },
        { type: 'application/ld+json', children: JSON.stringify(websiteJsonLd()) }
      ]
    }
  },
  shellComponent: RootDocument,
  component: Outlet
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
