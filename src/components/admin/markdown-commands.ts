import type { EditorView } from '@codemirror/view'

/** Wrap (or insert) markdown around the current selection. */
export function wrapSelection(view: EditorView, before: string, after: string, placeholder: string) {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  const inner = selected || placeholder
  const insert = `${before}${inner}${after}`
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + before.length, head: from + before.length + inner.length },
  })
  view.focus()
}

export function toggleLinePrefix(view: EditorView, prefix: string | ((line: string) => string)) {
  const { from, to } = view.state.selection.main
  const doc = view.state.doc
  const startLine = doc.lineAt(from)
  const endLine = doc.lineAt(to)
  const lines: { from: number; to: number; text: string }[] = []
  for (let n = startLine.number; n <= endLine.number; n++) {
    const line = doc.line(n)
    lines.push({ from: line.from, to: line.to, text: line.text })
  }
  const changes = lines.map((l) => {
    if (typeof prefix === 'function') {
      const next = prefix(l.text)
      return { from: l.from, to: l.to, insert: next }
    }
    const stripped = l.text.replace(/^(#{1,6}\s+|>\s+|[-*+]\s+)/, '')
    const has = l.text.startsWith(prefix)
    return { from: l.from, to: l.to, insert: has ? stripped : `${prefix}${l.text}` }
  })
  view.dispatch({ changes, sequential: false })
  view.focus()
}

export function setHeading(view: EditorView) {
  const { from } = view.state.selection.main
  const line = view.state.doc.lineAt(from)
  const match = line.text.match(/^(#{1,6})\s+/)
  let insert: string
  if (!match) insert = `## ${line.text}`
  else if (match[1].length >= 3) insert = `## ${line.text.replace(/^#{1,6}\s+/, '')}`
  else if (match[1].length === 2) insert = `### ${line.text.replace(/^#{1,6}\s+/, '')}`
  else insert = line.text.replace(/^#{1,6}\s+/, '')
  view.dispatch({ changes: { from: line.from, to: line.to, insert } })
  view.focus()
}

export function toggleCodeBlock(view: EditorView) {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  const before = view.state.sliceDoc(Math.max(0, from - 3), from)
  const insert = `\n\`\`\`ts\n${selected || ''}\n\`\`\`\n`
  if (selected) {
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + 7, head: from + 7 + selected.length },
    })
  } else {
    // if we're right after an opening fence, keep it simple and insert a block
    const prefix = before.endsWith('```') ? '' : ''
    view.dispatch({
      changes: { from, to, insert: prefix + insert },
      selection: { anchor: from + prefix.length + 8 },
    })
  }
  view.focus()
}

export function insertText(view: EditorView, text: string) {
  const { from, to } = view.state.selection.main
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + text.length },
  })
  view.focus()
}

export function replaceText(view: EditorView, needle: string, replacement: string) {
  const found = view.state.doc.toString().indexOf(needle)
  if (found < 0) return
  view.dispatch({
    changes: { from: found, to: found + needle.length, insert: replacement },
  })
}

export function insertMarkdownLink(view: EditorView, range: { from: number; to: number }, text: string, url: string) {
  const label = text.trim() || url
  const insert = `[${label}](${url})`
  const safeFrom = Math.min(range.from, view.state.doc.length)
  const safeTo = Math.min(range.to, view.state.doc.length)
  view.dispatch({
    changes: { from: safeFrom, to: safeTo, insert },
    selection: { anchor: safeFrom + insert.length },
  })
  view.focus()
}
