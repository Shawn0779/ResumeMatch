import {useRef, useState, type FormEvent} from 'react'
import {wordLabel, resumeCharacterLimit} from '../resume-text.mts'

// Let the browser own the text, selection and undo history for this page.
// Scoring and changes to application details can refresh the surrounding UI.
export function useEditor(text: string, onDraft: (text: string) => void) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [count, setCount] = useState(() => wordLabel(text))
  const [edited, setEdited] = useState(false)
  const input = {
    ref: field, id: 'draft', className: 'input', 'aria-label': 'Editable draft',
    maxLength: resumeCharacterLimit, defaultValue: text,
    onInput(event: FormEvent<HTMLTextAreaElement>) {
      const value = event.currentTarget.value
      setEdited(true)
      setCount(wordLabel(value))
      onDraft(value)
    }
  }
  return {input, count, edited, field}
}
