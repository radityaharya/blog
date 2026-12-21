// Shared by the server renderer, the admin editor and the MCP docs, so it must stay pure (no Node, no DOM).
//
// Blocks are written as directives, the markdown cousin of MDX components. They can't run code, so
// pasting one in is always safe:
//
//   :::callout{type="tip" title="Good to know"}   container: markdown inside, closed by the same number of colons
//   Body text.
//   :::
//
//   ::github                                      leaf: no body
//
// A container that holds other containers uses more colons than they do (::::tabs holds :::tab).

export type Attrs = Record<string, string | true>

const ATTR = /([A-Za-z][\w-]*)(?:\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s"'}]+)))?/g

export function parseAttrs(raw: string | undefined | null): Attrs {
  const out: Attrs = {}
  if (!raw) return out
  const body = raw.trim().replace(/^\{/, '').replace(/\}$/, '')
  for (const m of body.matchAll(ATTR)) {
    const v = m[2] ?? m[3]
    out[m[1]!] = v !== undefined ? v.replace(/\\(.)/g, '$1') : (m[4] ?? true)
  }
  return out
}

export function formatAttrs(attrs: Record<string, string | number | boolean | null | undefined>): string {
  const parts: string[] = []
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false || value === '') continue
    if (value === true) parts.push(key)
    else parts.push(`${key}="${String(value).replace(/\s*\n\s*/g, ' ').replace(/[\\"]/g, '\\$&')}"`)
  }
  return parts.length ? `{${parts.join(' ')}}` : ''
}

const OPEN = /^(:{3,})[ \t]*([a-z][a-z0-9-]*)[ \t]*(\{.*\})?[ \t]*$/
const LEAF = /^::(?!:)[ \t]*([a-z][a-z0-9-]*)[ \t]*(\{.*\})?[ \t]*$/
const FENCE = /^ {0,3}(`{3,}|~{3,})/
const FENCE_END = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

export interface BlockNode {
  name: string
  attrs: Attrs
  /** Offset of the opening line. */
  from: number
  /** Offset just after the closing line (before its newline). */
  to: number
  /** Inner markdown of a container, `null` for a leaf. */
  inner: string | null
}

export type Segment = { type: 'text'; text: string; from: number } | { type: 'block'; node: BlockNode }

interface Line {
  text: string
  start: number
  end: number
}

function toLines(source: string): Line[] {
  const lines: Line[] = []
  let start = 0
  for (;;) {
    const nl = source.indexOf('\n', start)
    const end = nl < 0 ? source.length : nl
    lines.push({ text: source.slice(start, end).replace(/\r$/, ''), start, end })
    if (nl < 0) break
    start = nl + 1
  }
  return lines
}

/**
 * Splits markdown into plain text and top-level blocks. Directives inside fenced code are left alone,
 * and a container with no closing line stays plain text. The block order here is what `data-block-index` means.
 */
export function splitBlocks(source: string): Segment[] {
  const lines = toLines(source)
  const segments: Segment[] = []
  let cursor = 0
  let fence: string | null = null

  const pushText = (to: number) => {
    if (to > cursor) segments.push({ type: 'text', text: source.slice(cursor, to), from: cursor })
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (fence) {
      const end = FENCE_END.exec(line.text)
      if (end && end[1]![0] === fence[0] && end[1]!.length >= fence.length) fence = null
      continue
    }
    const f = FENCE.exec(line.text)
    if (f) {
      fence = f[1]!
      continue
    }

    const open = OPEN.exec(line.text)
    if (open) {
      const colons = open[1]!.length
      const close = new RegExp(`^:{${colons}}[ \\t]*$`)
      let inFence: string | null = null
      let j = i + 1
      for (; j < lines.length; j++) {
        const t = lines[j]!.text
        if (inFence) {
          const end = FENCE_END.exec(t)
          if (end && end[1]![0] === inFence[0] && end[1]!.length >= inFence.length) inFence = null
          continue
        }
        const inner = FENCE.exec(t)
        if (inner) {
          inFence = inner[1]!
          continue
        }
        if (close.test(t)) break
      }
      if (j < lines.length) {
        pushText(line.start)
        const first = lines[i + 1]
        const inner = j === i + 1 ? '' : source.slice(first!.start, lines[j - 1]!.end).replace(/\r\n/g, '\n')
        segments.push({
          type: 'block',
          node: { name: open[2]!, attrs: parseAttrs(open[3]), from: line.start, to: lines[j]!.end, inner },
        })
        cursor = Math.min(lines[j]!.end + 1, source.length)
        i = j
      }
      continue
    }

    const leaf = LEAF.exec(line.text)
    if (leaf) {
      pushText(line.start)
      segments.push({ type: 'block', node: { name: leaf[1]!, attrs: parseAttrs(leaf[2]), from: line.start, to: line.end, inner: null } })
      cursor = Math.min(line.end + 1, source.length)
    }
  }
  pushText(source.length)
  return segments
}

/** Top-level blocks only, in document order. */
export const topLevelBlocks = (source: string) =>
  splitBlocks(source).flatMap((s) => (s.type === 'block' ? [s.node] : []))

/** One more colon than the deepest container inside, so nesting always closes correctly. */
function colonsFor(inner: string) {
  let deepest = 2
  for (const line of inner.split('\n')) {
    const m = /^(:{3,})[ \t]*[a-z]/.exec(line)
    if (m) deepest = Math.max(deepest, m[1]!.length)
  }
  return deepest + 1
}

export function serializeNode(name: string, attrs: Record<string, string | number | boolean | null | undefined>, inner: string | null) {
  const a = formatAttrs(attrs)
  if (inner === null) return `::${name}${a}`
  const colons = ':'.repeat(colonsFor(inner))
  return `${colons}${name}${a}\n${inner.replace(/\s+$/, '')}\n${colons}`
}

// ───────────────────────────── catalog ─────────────────────────────

export type FieldType = 'text' | 'textarea' | 'select' | 'number' | 'toggle'

export interface FieldDef {
  key: string
  label: string
  type: FieldType
  options?: { value: string; label: string }[]
  placeholder?: string
  default?: string | boolean
  min?: number
  max?: number
  help?: string
}

export interface BlockValues {
  attrs: Record<string, string | boolean>
  /** Markdown body (blocks with `body: 'markdown'`). */
  body: string
  items: { attrs: Record<string, string | boolean>; body: string }[]
}

export interface BlockDef {
  name: string
  label: string
  description: string
  group: 'Content' | 'Layout' | 'Live'
  /** `markdown`: free markdown inside. `items`: a list of child blocks. `none`: a single line. */
  body: 'none' | 'markdown' | 'items'
  fields: FieldDef[]
  /** Child block name, for `items` blocks. */
  itemName?: string
  itemLabel?: string
  itemFields?: FieldDef[]
  /** Whether each item has its own markdown body (otherwise it is a one-line leaf). */
  itemBody?: boolean
  sample: BlockValues
}

const option = (value: string, label: string) => ({ value, label })
const TONES = [option('', 'None'), option('peach', 'Peach'), option('aqua', 'Aqua'), option('lilac', 'Lilac')]
const COLUMNS = [option('2', '2 columns'), option('3', '3 columns')]

const item = (title: string, body = 'Describe it in a sentence or two.') => ({ attrs: { title }, body })

export const BLOCKS: BlockDef[] = [
  {
    name: 'callout',
    label: 'Callout',
    description: 'A highlighted box for a note, tip, warning or danger.',
    group: 'Content',
    body: 'markdown',
    fields: [
      {
        key: 'type',
        label: 'Style',
        type: 'select',
        options: [option('note', 'Note'), option('tip', 'Tip'), option('warning', 'Warning'), option('danger', 'Danger')],
        default: 'note',
      },
      { key: 'title', label: 'Title', type: 'text', placeholder: 'Optional. Defaults to the style name.' },
    ],
    sample: { attrs: { type: 'tip', title: 'Good to know' }, body: 'Write the message here. **Markdown** works.', items: [] },
  },
  {
    name: 'tabs',
    label: 'Tabs',
    description: 'Switchable panels, handy for install commands per package manager.',
    group: 'Content',
    body: 'items',
    fields: [],
    itemName: 'tab',
    itemLabel: 'Tab',
    itemFields: [{ key: 'title', label: 'Tab name', type: 'text', placeholder: 'npm' }],
    itemBody: true,
    sample: {
      attrs: {},
      body: '',
      items: [item('npm', '```bash\nnpm install my-package\n```'), item('bun', '```bash\nbun add my-package\n```')],
    },
  },
  {
    name: 'faq',
    label: 'FAQ',
    description: 'Questions that open and close.',
    group: 'Content',
    body: 'items',
    fields: [],
    itemName: 'question',
    itemLabel: 'Question',
    itemFields: [{ key: 'title', label: 'Question', type: 'text', placeholder: 'How does it work?' }],
    itemBody: true,
    sample: { attrs: {}, body: '', items: [item('How does it work?', 'A short, direct answer.'), item('Is it free?', 'Say so plainly.')] },
  },
  {
    name: 'steps',
    label: 'Steps',
    description: 'A numbered walkthrough.',
    group: 'Content',
    body: 'items',
    fields: [],
    itemName: 'step',
    itemLabel: 'Step',
    itemFields: [{ key: 'title', label: 'Step title', type: 'text', placeholder: 'Install it' }],
    itemBody: true,
    sample: { attrs: {}, body: '', items: [item('Install it', 'What to run or click.'), item('Configure it', 'What to change.'), item('Ship it')] },
  },
  {
    name: 'features',
    label: 'Feature grid',
    description: 'Cards in two or three columns.',
    group: 'Layout',
    body: 'items',
    fields: [{ key: 'columns', label: 'Columns', type: 'select', options: COLUMNS, default: '3' }],
    itemName: 'feature',
    itemLabel: 'Feature',
    itemFields: [
      { key: 'title', label: 'Title', type: 'text', placeholder: 'Fast' },
      { key: 'tone', label: 'Card colour', type: 'select', options: TONES, default: '', help: 'Use at most two colours on a screen.' },
    ],
    itemBody: true,
    sample: { attrs: { columns: '3' }, body: '', items: [item('Fast', 'One line on why.'), item('Simple', 'One line on why.'), item('Yours', 'One line on why.')] },
  },
  {
    name: 'stats',
    label: 'Numbers',
    description: 'Big figures with a label underneath.',
    group: 'Layout',
    body: 'items',
    fields: [],
    itemName: 'stat',
    itemLabel: 'Number',
    itemFields: [
      { key: 'value', label: 'Figure', type: 'text', placeholder: '12k' },
      { key: 'label', label: 'Label', type: 'text', placeholder: 'GitHub stars' },
    ],
    itemBody: false,
    sample: {
      attrs: {},
      body: '',
      items: [
        { attrs: { value: '12k', label: 'Downloads' }, body: '' },
        { attrs: { value: '99%', label: 'Uptime' }, body: '' },
        { attrs: { value: '3', label: 'Contributors' }, body: '' },
      ],
    },
  },
  {
    name: 'cta',
    label: 'Call to action',
    description: 'A banner with a headline and one button.',
    group: 'Layout',
    body: 'markdown',
    fields: [
      { key: 'title', label: 'Headline', type: 'text', placeholder: 'Ready to start?' },
      { key: 'label', label: 'Button text', type: 'text', placeholder: 'Get in touch' },
      { key: 'href', label: 'Button link', type: 'text', placeholder: '/contact, #section or https://…' },
      {
        key: 'tone',
        label: 'Look',
        type: 'select',
        options: [option('ink', 'Dark'), option('paper', 'Light')],
        default: 'ink',
      },
    ],
    sample: { attrs: { title: 'Ready to start?', label: 'Get in touch', href: '/contact', tone: 'ink' }, body: 'A supporting line, if you need one.', items: [] },
  },
  {
    name: 'gallery',
    label: 'Gallery',
    description: 'Images in a tidy grid. Add them as markdown images.',
    group: 'Layout',
    body: 'markdown',
    fields: [{ key: 'columns', label: 'Columns', type: 'select', options: COLUMNS, default: '3' }],
    sample: { attrs: { columns: '3' }, body: '![Describe the image](/media/…)\n![Describe the image](/media/…)\n![Describe the image](/media/…)', items: [] },
  },
  {
    name: 'github',
    label: 'GitHub stats',
    description: 'Live commits, stars, heatmap and languages from the connected accounts.',
    group: 'Live',
    body: 'none',
    fields: [],
    sample: { attrs: {}, body: '', items: [] },
  },
  {
    name: 'spotify',
    label: 'Spotify',
    description: 'What is playing now, plus top artists and tracks.',
    group: 'Live',
    body: 'none',
    fields: [],
    sample: { attrs: {}, body: '', items: [] },
  },
  {
    name: 'projects',
    label: 'Projects',
    description: 'Cards for the featured projects.',
    group: 'Live',
    body: 'none',
    fields: [{ key: 'count', label: 'How many', type: 'number', min: 1, max: 12, default: '3' }],
    sample: { attrs: { count: '3' }, body: '', items: [] },
  },
  {
    name: 'posts',
    label: 'Latest posts',
    description: 'The newest posts. Hidden while the blog is switched off.',
    group: 'Live',
    body: 'none',
    fields: [
      { key: 'count', label: 'How many', type: 'number', min: 1, max: 12, default: '4' },
      { key: 'tag', label: 'Only this tag', type: 'text', placeholder: 'Optional tag slug' },
    ],
    sample: { attrs: { count: '4' }, body: '', items: [] },
  },
  {
    name: 'form',
    label: 'Form',
    description: 'A contact, waitlist or feedback form. Replies land in the admin inbox.',
    group: 'Live',
    body: 'none',
    fields: [
      { key: 'id', label: 'Form name', type: 'text', placeholder: 'contact', default: 'contact', help: 'Shown in the inbox so you can tell forms apart.' },
      {
        key: 'kind',
        label: 'Kind',
        type: 'select',
        options: [option('contact', 'Contact (name, email, message)'), option('waitlist', 'Waitlist (email)'), option('feedback', 'Feedback (message, optional email)')],
        default: 'contact',
      },
      { key: 'title', label: 'Heading', type: 'text', placeholder: 'Send a message' },
      { key: 'button', label: 'Button text', type: 'text', placeholder: 'Send', default: 'Send' },
      { key: 'success', label: 'Thank-you message', type: 'text', placeholder: 'Thanks, got it.' },
    ],
    sample: { attrs: { id: 'contact', kind: 'contact', title: 'Send a message' }, body: '', items: [] },
  },
]

export const blockDef = (name: string) => BLOCKS.find((b) => b.name === name)

/** Blocks that render as React components. The server leaves an empty `.blk-widget` placeholder for them. */
export const WIDGETS = ['github', 'spotify', 'projects', 'posts', 'form'] as const

/** Matches the placeholder the server leaves for a live block. Group 1 is its data-* attributes. */
export const WIDGET_RE = /<div class="blk blk-widget"([^>]*)><\/div>/g

const unescapeHtml = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]!)

export function parseWidgetTag(raw: string): { name: string; attrs: Record<string, unknown> } {
  const data: Record<string, string> = {}
  for (const m of raw.matchAll(/data-([a-z-]+)="([^"]*)"/g)) data[m[1]!] = unescapeHtml(m[2]!)
  let attrs: Record<string, unknown> = {}
  try {
    attrs = JSON.parse(data.attrs ?? '{}')
  } catch {}
  return { name: data.widget ?? '', attrs }
}

/** Only links that cannot run script. */
export function safeHref(href: unknown): string {
  const v = typeof href === 'string' ? href.trim() : ''
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(v) ? v : '#'
}

const defaultOf = (f: FieldDef) => f.default ?? (f.type === 'toggle' ? false : '')

function readAttrs(fields: FieldDef[], attrs: Attrs): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {}
  for (const f of fields) {
    const v = attrs[f.key]
    out[f.key] = v === undefined ? defaultOf(f) : f.type === 'toggle' ? v === true || v === 'true' : String(v)
  }
  return out
}

/** Turns a parsed block back into the form values the editor shows. */
export function valuesFromNode(def: BlockDef, node: BlockNode): BlockValues {
  const values: BlockValues = { attrs: readAttrs(def.fields, node.attrs), body: '', items: [] }
  if (def.body === 'markdown') values.body = (node.inner ?? '').replace(/^\n+|\s+$/g, '')
  if (def.body === 'items' && node.inner) {
    for (const seg of splitBlocks(node.inner)) {
      if (seg.type !== 'block' || seg.node.name !== def.itemName) continue
      values.items.push({
        attrs: readAttrs(def.itemFields ?? [], seg.node.attrs),
        body: (seg.node.inner ?? '').replace(/^\n+|\s+$/g, ''),
      })
    }
  }
  return values
}

function changed(fields: FieldDef[], attrs: Record<string, string | boolean>) {
  const out: Record<string, string | boolean> = {}
  for (const f of fields) {
    const v = attrs[f.key]
    if (v !== undefined && v !== defaultOf(f)) out[f.key] = v
  }
  return out
}

/** Writes form values back as directive source. Defaults are left out to keep the markdown tidy. */
export function serializeBlock(def: BlockDef, values: BlockValues): string {
  const attrs = changed(def.fields, values.attrs)
  if (def.body === 'none') return serializeNode(def.name, attrs, null)
  if (def.body === 'markdown') return serializeNode(def.name, attrs, values.body.trim() ? values.body : '')
  const inner = values.items
    .map((i) =>
      serializeNode(def.itemName!, changed(def.itemFields ?? [], i.attrs), def.itemBody ? (i.body.trim() ? i.body : '') : null),
    )
    .join('\n\n')
  return serializeNode(def.name, attrs, inner)
}

/** A starter block with sensible content, for the Insert menu. */
export function sampleSource(def: BlockDef) {
  return serializeBlock(def, def.sample)
}

/** Reference for AI clients, generated from the catalog so it never drifts from the real syntax. */
export function blockDocs(): string {
  const lines = [
    'Content blocks (MDX-style, safe: no code runs). Write them in any markdown body, on their own lines.',
    'Container: `:::name{key="value"}` … `:::`. Leaf (no body): `::name{key="value"}`. A container that holds containers uses more colons (`::::tabs` holds `:::tab`).',
    '',
  ]
  for (const b of BLOCKS) {
    const attrs = b.fields.map((f) => f.key + (f.options ? `(${f.options.map((o) => o.value || 'none').join('|')})` : '')).join(', ')
    lines.push(`- ${b.name}: ${b.description}${attrs ? ` Attributes: ${attrs}.` : ''}`)
    lines.push(sampleSource(b).replace(/^/gm, '    '))
  }
  lines.push('', 'Live blocks (github, spotify, projects, posts, form) only work at the top level of a page, not inside another block.')
  return lines.join('\n')
}
