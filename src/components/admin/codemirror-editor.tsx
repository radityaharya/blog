import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { Prec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import CodeMirror from '@uiw/react-codemirror'
import { useEffect, useMemo, useRef } from 'react'
import { insertText, replaceText, wrapSelection } from './markdown-commands'

export interface CodeMirrorEditorProps {
  value: string
  onChange: (value: string) => void
  onViewReady: (view: EditorView | null) => void
  uploadFiles: (files: File[]) => Promise<{ url: string; alt: string }[]>
  onRequestLink: () => void
  placeholder?: string
  minHeight?: string
}

const adminHighlight = HighlightStyle.define([
  { tag: [t.heading1, t.heading2, t.heading3, t.heading4], fontWeight: '700', color: 'var(--foreground)' },
  { tag: t.heading1, fontSize: '1.3em' },
  { tag: t.heading2, fontSize: '1.15em' },
  { tag: t.strong, fontWeight: '700', color: 'var(--foreground)' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: [t.link, t.url], color: 'var(--brand-text)', textDecoration: 'underline' },
  { tag: [t.monospace, t.meta], color: 'var(--brand-text)' },
  { tag: t.quote, color: 'var(--muted-foreground)', fontStyle: 'italic' },
  { tag: t.contentSeparator, color: 'var(--muted-foreground)' },
  { tag: [t.processingInstruction, t.labelName], color: 'var(--muted-foreground)' },
])

const editorTheme = EditorView.theme({
  '&': { backgroundColor: 'var(--card)', color: 'var(--foreground)', fontFamily: 'var(--font-mono)', fontSize: 'var(--editor-size, 14px)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.75' },
  '.cm-content': { padding: '16px 0', caretColor: 'var(--foreground)' },
  '.cm-line': { padding: '0 16px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--foreground)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, .cm-content ::selection, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
    backgroundColor: 'color-mix(in oklab, var(--brand) 55%, transparent) !important',
  },
  '.cm-activeLine': { backgroundColor: 'color-mix(in oklab, var(--muted) 45%, transparent)' },
  '.cm-placeholder': { color: 'var(--muted-foreground)', fontStyle: 'normal' },
  '.cm-tooltip': { border: '1px solid var(--border)', borderRadius: '12px', backgroundColor: 'var(--card)', boxShadow: 'var(--shadow-float)' },
})

const basicSetup = {
  lineNumbers: false,
  foldGutter: false,
  highlightActiveLineGutter: false,
  highlightActiveLine: true,
  autocompletion: false,
  bracketMatching: false,
  closeBrackets: true,
  drawSelection: true,
  dropCursor: false,
  allowMultipleSelections: true,
  indentOnInput: true,
  searchKeymap: true,
}

function imageFiles(list: FileList | null | undefined): File[] {
  if (!list) return []
  return Array.from(list).filter(
    (f) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(f.name),
  )
}

/**
 * The actual CodeMirror binding. Loaded lazily from markdown-editor.tsx so the
 * CMS shell and login screen stay light. Browser-only.
 */
export default function CodeMirrorEditor({
  value,
  onChange,
  onViewReady,
  uploadFiles,
  onRequestLink,
  placeholder,
  minHeight = '420px',
}: CodeMirrorEditorProps) {
  const uploadRef = useRef(uploadFiles)
  const linkRef = useRef(onRequestLink)
  const onChangeRef = useRef(onChange)
  const readyRef = useRef(onViewReady)
  const viewRef = useRef<EditorView | null>(null)
  uploadRef.current = uploadFiles
  linkRef.current = onRequestLink
  onChangeRef.current = onChange
  readyRef.current = onViewReady

  const extensions = useMemo(() => {
    async function handleFiles(files: File[], view: EditorView) {
      for (const file of files) {
        const marker = `![uploading ${file.name}…]()`
        insertText(view, marker)
        try {
          const [res] = await uploadRef.current([file])
          if (res) replaceText(view, marker, `![${res.alt || file.name}](${res.url})`)
          else replaceText(view, marker, '')
        } catch {
          replaceText(view, marker, '')
        }
      }
    }

    return [
      markdown({ base: markdownLanguage, codeLanguages: languages }),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': 'Markdown content', spellcheck: 'true' }),
      editorTheme,
      syntaxHighlighting(adminHighlight),
      Prec.highest(
        keymap.of([
          {
            key: 'Mod-b',
            run: (view) => {
              wrapSelection(view, '**', '**', 'bold text')
              return true
            },
          },
          {
            key: 'Mod-i',
            run: (view) => {
              wrapSelection(view, '_', '_', 'italic text')
              return true
            },
          },
          {
            key: 'Mod-k',
            run: () => {
              linkRef.current()
              return true
            },
          },
        ]),
      ),
      EditorView.domEventHandlers({
        drop(event, view) {
          const files = imageFiles(event.dataTransfer?.files)
          if (!files.length) return false
          event.preventDefault()
          const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
          if (pos != null) view.dispatch({ selection: { anchor: pos } })
          void handleFiles(files, view)
          return true
        },
        paste(event, view) {
          const files = imageFiles(event.clipboardData?.files)
          if (!files.length) return false
          event.preventDefault()
          void handleFiles(files, view)
          return true
        },
      }),
    ]
  }, [])

  useEffect(() => {
    return () => {
      readyRef.current(null)
    }
  }, [])

  return (
    <CodeMirror
      value={value}
      onChange={(val) => onChangeRef.current(val)}
      onCreateEditor={(view) => {
        viewRef.current = view
        readyRef.current(view)
      }}
      extensions={extensions}
      theme="none"
      basicSetup={basicSetup}
      placeholder={placeholder}
      minHeight={minHeight}
      className="admin-codemirror h-full touch:[--editor-size:16px]"
    />
  )
}
