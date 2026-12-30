import {useLayoutEffect, useRef, useState, type FormEvent} from 'react'
import {wordLabel, resumeCharacterLimit} from '../resume-text.mts'
import {Icon} from './shared.tsx'

export type EditorProps = {
  undo: boolean
  redo: boolean
  checkpoint?: string
  revision: number
  onDraft: (text: string, type: string, end: number) => void
}

export function EditControls({undo,redo}: Pick<EditorProps,'undo'|'redo'>) {
  return <div className="editHistory" role="group" aria-label="Draft history">
    <button type="button" className="link" data-act="undoDraft" title="Undo" aria-label="Undo" disabled={!undo}>
      <Icon name="rotate-ccw"/>
    </button>
    <button type="button" className="link" data-act="redoDraft" title="Redo" aria-label="Redo" disabled={!redo}>
      <Icon name="rotate-ccw"/>
    </button>
  </div>
}

// Keep the native selection and composition while typing. Only explicit
// history steps replace the textarea value, even when a scan rerenders it.
export function useEditor(text: string, onDraft: EditorProps['onDraft'], revision: number, checkpoint?: string) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [count, setCount] = useState(() => wordLabel(text))
  const [modified, setModified] = useState(checkpoint !== undefined && text !== checkpoint)
  const [edited, setEdited] = useState(false)
  useLayoutEffect(() => {
    const el = field.current!
    setModified(checkpoint !== undefined && text !== checkpoint)
    if (el.value === text) return
    const scroll = el.scrollTop
    const before = el.value
    let i = 0
    while (i < Math.min(before.length,text.length) && before[before.length-i-1] === text[text.length-i-1]) i++
    el.value = text
    el.setSelectionRange(text.length-i,text.length-i)
    el.scrollTop = scroll
    setCount(wordLabel(text))
    setEdited(false)
  }, [revision, checkpoint])

  useLayoutEffect(() => {
    const el = field.current!
    function step(event: Event, redo: boolean) {
      if (!event.cancelable || event.defaultPrevented) return
      event.preventDefault()
      el.closest('.editor')?.querySelector<HTMLButtonElement>(redo ? '[data-act=redoDraft]' : '[data-act=undoDraft]')?.click()
    }
    function key(event: KeyboardEvent) {
      if (event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return
      const k = event.key.toLowerCase()
      if (k === 'z') step(event,event.shiftKey)
      if (k === 'y' && event.ctrlKey && !event.shiftKey) step(event,true)
    }
    function input(event: InputEvent) {
      if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') step(event,event.inputType === 'historyRedo')
    }
    el.addEventListener('keydown',key)
    el.addEventListener('beforeinput',input)
    return () => {
      el.removeEventListener('keydown',key)
      el.removeEventListener('beforeinput',input)
    }
  }, [])
  const input = {
    ref: field, id: 'draft', className: 'input', 'aria-label': 'Editable draft',
    maxLength: resumeCharacterLimit, defaultValue: text,
    onInput(event: FormEvent<HTMLTextAreaElement>) {
      const {value,selectionEnd} = event.currentTarget
      setEdited(true)
      setCount(wordLabel(value))
      setModified(checkpoint !== undefined && value !== checkpoint)
      onDraft(value,(event.nativeEvent as InputEvent).inputType,selectionEnd)
    }
  }
  return {input, count, modified, edited, field}
}

export function DraftStatus() {
  return <div className="row draftReminder">
    <small role="status">Unsaved edits</small>
    <button type="button" className="link" data-act="revertDraft">Revert draft</button>
  </div>
}
