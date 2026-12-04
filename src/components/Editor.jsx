import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLineGutter, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, redo, undo } from '@codemirror/commands'
import { HighlightStyle, bracketMatching, syntaxHighlighting } from '@codemirror/language'
import { json } from '@codemirror/lang-json'
import { tags } from '@lezer/highlight'

const theme = EditorView.theme({
  '&': { background: 'transparent', color: '#e1eaf5', fontSize: '13px', height: '100%' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', overflow: 'auto', lineHeight: '1.51' },
  '.cm-content': { padding: '7px 8px 8px', caretColor: '#ff4965' },
  '.cm-line': { padding: '0 4px' },
  '.cm-gutters': { background: '#181f28', border: 'none', color: '#aeb9c8', paddingRight: '6px', minWidth: '40px' },
  '.cm-lineNumbers .cm-gutterElement': { paddingLeft: '8px', minWidth: '26px' },
  '.cm-activeLineGutter': { background: '#222b37', color: '#f0f6fc' },
  '.cm-placeholder': { color: '#8492a3' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { background: '#37455a' },
  '.cm-cursor': { borderLeftColor: '#ff4965' },
  '.cm-matchingBracket': { background: '#3a2a34', outline: '1px solid #f32f4c' },
}, { dark: true })
const syntax = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.propertyName, color: '#62ddf3' },
  { tag: tags.string, color: '#ffad67' },
  { tag: tags.number, color: '#ffd474' },
  { tag: [tags.bool, tags.null], color: '#ff8ca4' },
  { tag: tags.keyword, color: '#c4a7ff' },
  { tag: tags.punctuation, color: '#dae5f0' },
]))

export const Editor = forwardRef(function Editor({ value, onChange, label, mode, readOnly = false, hint = '' }, ref) {
  const host = useRef(null)
  const editor = useRef(null)
  const latest = useRef(onChange)
  const language = useRef(new Compartment())
  const placeholderSlot = useRef(new Compartment())
  const syncing = useRef(false)
  latest.current = onChange
  useImperativeHandle(ref, () => ({
    undo: () => { if (editor.current) undo(editor.current) },
    redo: () => { if (editor.current) redo(editor.current) },
    focus: () => editor.current?.focus(),
  }), [])

  useLayoutEffect(() => {
    const state = EditorState.create({
      doc: value,
      extensions: [
        theme, syntax, lineNumbers(), drawSelection(), bracketMatching(),
        EditorView.contentAttributes.of({
          'aria-label': label, 'aria-readonly': String(readOnly), spellcheck: 'false',
          ...(readOnly ? { tabindex: '0' } : {}),
        }),
        EditorView.editable.of(!readOnly),
        EditorState.readOnly.of(readOnly),
        language.current.of(mode === 'json' ? json() : []),
        placeholderSlot.current.of(hint ? placeholder(hint) : []),
        ...(readOnly ? [] : [history(), highlightActiveLineGutter(), keymap.of([...historyKeymap, ...defaultKeymap])]),
        EditorView.updateListener.of(update => {
          if (update.docChanged && !syncing.current) latest.current?.(update.state.doc.toString())
        }),
      ],
    })
    const view = new EditorView({ state, parent: host.current })
    editor.current = view
    return () => { view.destroy(); editor.current = null }
    // Editor identity is supplied by the caller through the React key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label, readOnly])

  useEffect(() => {
    const view = editor.current
    if (view && view.state.doc.toString() !== value) {
      syncing.current = true
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
      syncing.current = false
    }
  }, [value])
  useEffect(() => {
    editor.current?.dispatch({ effects: [language.current.reconfigure(mode === 'json' ? json() : []), placeholderSlot.current.reconfigure(hint ? placeholder(hint) : [])] })
  }, [mode, hint])

  return <div className="code-editor" ref={host} />
})
