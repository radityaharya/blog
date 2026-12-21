import { Marked, type Tokens } from 'marked'
import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { PeleError, render as renderPele } from 'pele'
import { BLOCKS, WIDGETS, blockDef, safeHref, splitBlocks, type Attrs, type BlockNode } from '#/lib/blocks'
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

export interface RenderOptions {
  /** Wrap each top-level block so the CMS preview can attach controls to it. */
  editor?: boolean
  /** Leave live blocks (GitHub, forms…) out, for feeds and other places that cannot run React. */
  widgets?: boolean
}

const pick = <T extends string>(value: string | true | undefined, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback
const text = (value: string | true | undefined) => (typeof value === 'string' ? value : '')

let tabsCount = 0

/**
 * Markdown → HTML with shiki highlighting (dual theme via CSS vars),
 * heading anchors, a TOC, lazy images, and `:::block` directives (see src/lib/blocks.ts).
 * MDX-style import/JSX lines from the legacy Astro content are stripped by the seeder, not here.
 */
export async function renderMarkdown(source: string, options: RenderOptions = {}): Promise<RenderResult> {
  const highlighter = await getHighlighter()
  const loaded = new Set(highlighter.getLoadedLanguages())
  const toc: TocItem[] = []
  const seen = new Map<string, number>()
  const widgets = options.widgets !== false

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
  const markdown = async (md: string) =>
    (await marked.parse(md)).replace(/<p>(<figure class="prose-figure">[\s\S]*?<\/figure>)<\/p>/g, '$1')

  // Live blocks only work at the top level of a page, where <Prose> can swap the placeholder for a component.
  const widget = (node: BlockNode, top: boolean) => {
    if (!top || !widgets || !(WIDGETS as readonly string[]).includes(node.name)) return ''
    if (options.editor) {
      const label = escapeHtml(blockDef(node.name)?.label ?? node.name)
      return `<div class="blk blk-widget-preview"><span>${label}</span> shows live data on the published page.</div>\n`
    }
    return `<div class="blk blk-widget" data-widget="${node.name}" data-attrs="${escapeHtml(JSON.stringify(node.attrs))}"></div>\n`
  }

  const items = async (node: BlockNode, itemName: string) =>
    Promise.all(
      splitBlocks(node.inner ?? '').flatMap((s) =>
        s.type === 'block' && s.node.name === itemName
          ? [fragment(s.node.inner ?? '').then((html) => ({ attrs: s.node.attrs, html }))]
          : [],
      ),
    )

  async function block(node: BlockNode, top: boolean): Promise<string> {
    const a: Attrs = node.attrs
    const body = () => fragment(node.inner ?? '')
    switch (node.name) {
      case 'callout': {
        const type = pick(a.type, ['note', 'tip', 'warning', 'danger'], 'note')
        const label = text(a.title) || type[0]!.toUpperCase() + type.slice(1)
        return `<aside class="blk blk-callout" data-type="${type}"><p class="blk-label">${escapeHtml(label)}</p><div class="blk-body">${await body()}</div></aside>\n`
      }
      case 'tabs': {
        const tabs = (await items(node, 'tab')).slice(0, 8)
        if (!tabs.length) return ''
        const id = `tabs${tabsCount++}`
        const radios = tabs.map((_, i) => `<input type="radio" name="${id}" id="${id}-${i}" class="blk-radio"${i === 0 ? ' checked' : ''}>`).join('')
        const labels = tabs
          .map((t, i) => `<label for="${id}-${i}">${escapeHtml(text(t.attrs.title) || `Tab ${i + 1}`)}</label>`)
          .join('')
        const panels = tabs.map((t) => `<section class="blk-panel">${t.html}</section>`).join('')
        return `<div class="blk blk-tabs">${radios}<div class="blk-tablist">${labels}</div>${panels}</div>\n`
      }
      case 'faq': {
        const qs = await items(node, 'question')
        if (!qs.length) return ''
        const rows = qs
          .map((q) => `<details><summary>${escapeHtml(text(q.attrs.title) || 'Question')}</summary><div class="blk-body">${q.html}</div></details>`)
          .join('')
        return `<div class="blk blk-faq">${rows}</div>\n`
      }
      case 'steps': {
        const steps = await items(node, 'step')
        if (!steps.length) return ''
        const rows = steps
          .map((s) => `<li><p class="blk-step-title">${escapeHtml(text(s.attrs.title) || 'Step')}</p><div class="blk-body">${s.html}</div></li>`)
          .join('')
        return `<ol class="blk blk-steps">${rows}</ol>\n`
      }
      case 'features': {
        const cols = pick(a.columns, ['2', '3'], '3')
        const cards = (await items(node, 'feature'))
          .map((f) => {
            const tone = pick(f.attrs.tone, ['', 'peach', 'aqua', 'lilac'], '')
            return `<div class="blk-feature"${tone ? ` data-tone="${tone}"` : ''}><p class="blk-feature-title">${escapeHtml(text(f.attrs.title))}</p><div class="blk-body">${f.html}</div></div>`
          })
          .join('')
        return `<div class="blk blk-features" data-cols="${cols}">${cards}</div>\n`
      }
      case 'stats': {
        const stats = splitBlocks(node.inner ?? '').flatMap((s) => (s.type === 'block' && s.node.name === 'stat' ? [s.node.attrs] : []))
        const cells = stats
          .map((s) => `<div class="blk-stat"><p class="blk-stat-value">${escapeHtml(text(s.value))}</p><p class="blk-stat-label">${escapeHtml(text(s.label))}</p></div>`)
          .join('')
        return `<div class="blk blk-stats">${cells}</div>\n`
      }
      case 'cta': {
        const tone = pick(a.tone, ['ink', 'paper'], 'ink')
        const inner = (node.inner ?? '').trim()
        const label = text(a.label)
        const button = label ? `<a class="blk-cta-btn" href="${escapeHtml(safeHref(a.href))}">${escapeHtml(label)}</a>` : ''
        return `<div class="blk blk-cta" data-tone="${tone}"><div class="blk-cta-copy"><p class="blk-cta-title">${escapeHtml(text(a.title))}</p>${inner ? `<div class="blk-body">${await body()}</div>` : ''}</div>${button}</div>\n`
      }
      case 'gallery': {
        const cols = pick(a.columns, ['2', '3'], '3')
        return `<div class="blk blk-gallery" data-cols="${cols}">${await body()}</div>\n`
      }
      default:
        return widget(node, top)
    }
  }

  let blockIndex = 0
  async function fragment(md: string, top = false): Promise<string> {
    const segments = splitBlocks(md)
    const parts = await Promise.all(
      segments.map(async (seg) => {
        if (seg.type === 'text') return seg.text.trim() ? markdown(seg.text) : ''
        // Counted synchronously and for every top-level block, so it matches topLevelBlocks() in the editor.
        const index = top ? blockIndex++ : -1
        const def = blockDef(seg.node.name)
        if (!def) return markdown(md.slice(seg.node.from, seg.node.to))
        const html = await block(seg.node, top)
        if (index < 0 || !options.editor) return html
        return `<div class="blk-edit" data-block-index="${index}" data-block-name="${def.name}">${html || '<p class="blk-empty">This block is empty.</p>'}</div>`
      }),
    )
    return parts.join('')
  }

  const html = await fragment(source, true)
  const words = source.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length
  return { html, toc, readingMinutes: Math.max(1, Math.round(words / 220)) }
}

/** Names of every block, for docs. */
export const BLOCK_NAMES = BLOCKS.map((b) => b.name)
