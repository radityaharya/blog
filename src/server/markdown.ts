import { Marked, type Tokens } from 'marked'
import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { PeleError, render as renderPele } from 'pele'
import type { TocItem } from '#/lib/types'

const DIAGRAM_FONT = "'Instrument Sans', ui-sans-serif, system-ui, sans-serif"
let diagramCount = 0

// Fine-grained shiki: only the languages we actually write in, JS regex engine
// (no WASM) so it runs cleanly inside a Worker.
let highlighterPromise: Promise<HighlighterCore> | null = null
function getHighlighter() {
  highlighterPromise ??= createHighlighterCore({
    themes: [import('@shikijs/themes/github-light'), import('@shikijs/themes/github-dark-dimmed')],
    langs: [
      import('@shikijs/langs/bash'),
      import('@shikijs/langs/typescript'),
      import('@shikijs/langs/tsx'),
      import('@shikijs/langs/javascript'),
      import('@shikijs/langs/jsx'),
      import('@shikijs/langs/json'),
      import('@shikijs/langs/yaml'),
      import('@shikijs/langs/php'),
      import('@shikijs/langs/python'),
      import('@shikijs/langs/css'),
      import('@shikijs/langs/html'),
      import('@shikijs/langs/toml'),
      import('@shikijs/langs/dockerfile'),
      import('@shikijs/langs/sql'),
      import('@shikijs/langs/markdown'),
    ],
    engine: createJavaScriptRegexEngine(),
  })
  return highlighterPromise
}

const LANG_ALIASES: Record<string, string> = {
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  ts: 'typescript',
  js: 'javascript',
  yml: 'yaml',
  md: 'markdown',
  docker: 'dockerfile',
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

// Mermaid fences become inline SVG at render time (no client JS). On a syntax
// error we return null so the fence falls back to a plain code block.
function renderDiagram(source: string) {
  try {
    const { svg, type } = renderPele(source, { fontFamily: DIAGRAM_FONT, idPrefix: `d${diagramCount++}` })
    return `<figure class="prose-diagram" data-diagram="${escapeHtml(type)}">${svg}<details><summary>Diagram source</summary><pre><code>${escapeHtml(source)}</code></pre></details></figure>\n`
  } catch (error) {
    if (!(error instanceof PeleError)) throw error
    console.warn('mermaid render failed:', error.message)
    return null
  }
}

export interface RenderResult {
  html: string
  toc: TocItem[]
  readingMinutes: number
}

/**
 * Markdown → HTML with shiki highlighting (dual theme via CSS vars),
 * heading anchors, a TOC, and lazy images. MDX-style import/JSX lines from the
 * legacy Astro content are stripped by the seeder, not here.
 */
export async function renderMarkdown(source: string): Promise<RenderResult> {
  const highlighter = await getHighlighter()
  const loaded = new Set(highlighter.getLoadedLanguages())
  const toc: TocItem[] = []
  const seen = new Map<string, number>()

  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens)
        let id = slugify(inner) || 'section'
        const n = seen.get(id) ?? 0
        seen.set(id, n + 1)
        if (n) id = `${id}-${n}`
        if (depth >= 2 && depth <= 3) toc.push({ id, text: inner.replace(/<[^>]+>/g, ''), depth })
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${depth}>\n`
      },
      code({ text, lang }: Tokens.Code) {
        const raw = (lang ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? ''
        if (raw === 'mermaid') {
          const diagram = renderDiagram(text)
          if (diagram) return diagram
        }
        const resolved = LANG_ALIASES[raw] ?? raw
        const language = loaded.has(resolved) ? resolved : 'text'
        const html = highlighter.codeToHtml(text, {
          lang: language,
          themes: { light: 'github-light', dark: 'github-dark-dimmed' },
          defaultColor: false,
        })
        const label = raw || 'text'
        return `<figure class="code-block" data-lang="${escapeHtml(label)}"><figcaption><span>${escapeHtml(label)}</span><button type="button" class="copy-btn" data-copy>Copy</button></figcaption>${html}</figure>\n`
      },
      image({ href, title, text }: Tokens.Image) {
        const t = title ? ` title="${escapeHtml(title)}"` : ''
        const cap = text ? `<figcaption>${escapeHtml(text)}</figcaption>` : ''
        return `<figure class="prose-figure"><img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${t} loading="lazy" decoding="async" />${cap}</figure>`
      },
      link({ href, title, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens)
        const external = /^https?:\/\//.test(href) && !href.includes('radityaharya.com')
        const t = title ? ` title="${escapeHtml(title)}"` : ''
        const ext = external ? ' target="_blank" rel="noopener noreferrer"' : ''
        return `<a href="${escapeHtml(href)}"${t}${ext}>${inner}</a>`
      },
    },
  })

  // Images are block-level figures; unwrap them from the <p> marked adds.
  const html = (await marked.parse(source)).replace(/<p>(<figure class="prose-figure">[\s\S]*?<\/figure>)<\/p>/g, '$1')
  const words = source.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length
  return { html, toc, readingMinutes: Math.max(1, Math.round(words / 220)) }
}
