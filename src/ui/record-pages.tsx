import {useRef, useState, type ComponentProps, type DragEvent, type ReactNode} from 'react'
import {transferLink} from '../job-links.mts'
import {JobList, Versions} from './records.tsx'
import {Action, Icon} from './shared.tsx'

function Header({title, description, children}: {title: string; description: string; children?: ReactNode}) {
  return <div className="pageTop row">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    <div className="tools">{children}</div>
  </div>
}

export function History({location, hasScan, ...props}: ComponentProps<typeof Versions> & {
  location: string; hasScan: boolean
}) {
  return <div className="page versionsPage">
    <Header title="Resume versions" description={'Saved resumes, job descriptions and drafts ' + location + '.'}>
      {props.versions.length + Number(hasScan) > 1 && <Action action="compareVersions" icon="scale" variant="btn">Compare versions</Action>}
      {hasScan ? <Action action="save" icon="plus" variant="primary">Save current scan</Action>
        : <Action action="edit" icon="plus" variant="primary">New scan</Action>}
    </Header>
    <div id="recordList"><Versions {...props}/></div>
  </div>
}

export type SaveLink = (text: string, label: string, onError: (message: string) => void) => void

// The tracker accepts drops anywhere on the page. The Studio dialog limits them to its form.
function PostingEntry({onSave, children, compact}: {onSave: SaveLink; children?: ReactNode; compact?: boolean}) {
  const field = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  const [filled, setFilled] = useState(false)
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const [manual, setManual] = useState(false)
  function save(text: string, label = '') {
    revision.current++
    onSave(text, label, setError)
  }
  function accept(data: DataTransfer) {
    const {url, label} = transferLink(data)
    revision.current++
    if (!url) {
      setError('Paste or drop a single job posting link.')
      field.current?.focus()
      return
    }
    if (field.current) field.current.value = url
    setFilled(true)
    save(url, label)
  }
  async function paste() {
    const pending = ++revision.current
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) throw Error('Empty clipboard')
      if (field.current && !field.current.value && revision.current === pending && !field.current.closest('dialog:not([open])')) save(text)
    } catch {
      if (!field.current || revision.current !== pending) return
      field.current.focus()
      setManual(true)
    }
  }
  const drop = {
    onDragOver(event: DragEvent) {
      event.preventDefault()
      if (Array.from(event.dataTransfer.types ?? []).includes('application/x-resumematch-job')) return
      event.dataTransfer.dropEffect = 'copy'
      setOver(true)
    },
    onDragLeave(event: DragEvent) {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false)
    },
    onDrop(event: DragEvent) {
      event.preventDefault()
      setOver(false)
      if (!Array.from(event.dataTransfer.types ?? []).includes('application/x-resumematch-job')) accept(event.dataTransfer)
    }
  }
  const form = <form id="linkForm" autoComplete="off" noValidate {...(children ? {} : drop)}
    onSubmit={event => {event.preventDefault(); save(field.current?.value ?? '')}}>
    <div className={'linkDrop' + (over ? ' over' : '')}>
      <Icon name="link" size={21}/>
      <input ref={field} id="posting" name="posting" inputMode="url" type="text" aria-label="Job posting link"
        aria-describedby="linkHelp linkError" placeholder={compact ? 'Paste link to save' : 'Paste or drop a job link'} maxLength={8192}
        spellCheck={false} autoCapitalize="off" enterKeyHint="go" aria-invalid={!!error}
        onInput={event => {
          revision.current++
          setFilled(!!event.currentTarget.value)
          setError('')
          setManual(false)
        }}
        onPaste={event => {
          const input = event.currentTarget
          if (input.value && (input.selectionStart !== 0 || input.selectionEnd !== input.value.length)) return
          event.preventDefault()
          accept(event.clipboardData)
        }}/>
      <button type="button" title="Paste and save" aria-label="Paste and save job link"
        className="quickpaste" hidden={filled} onClick={paste}><Icon name="clipboard-paste" size={19}/></button>
      {(!compact || filled) && <button type="submit" className="primary"><Icon name="plus"/>Save job</button>}
    </div>
    <small id="linkHelp" className={compact && !manual ? undefined : 'meta'} hidden={compact && !manual}>{manual ? 'Paste with your keyboard or the device’s Paste command.'
      : 'Paste or drop to save instantly. ' + (children ? 'You can edit the details later.' : 'Your match score will be attached.')}</small>
    <p className={error ? 'error on' : 'error'} id="linkError" role="alert">{error}</p>
  </form>
  if (!children) return form
  return <div className={compact ? 'page tracker compact' : 'page tracker'} {...drop}>
    <Header title="Job tracker" description={compact ? '' : 'Save a link or add the details yourself.'}>
      <Action action="schedule" variant="btn" icon="calendar-clock">Follow-ups</Action>
      <Action action="manualJob" variant="btn" icon="plus">Add manually</Action>
    </Header>
    {form}
    <div id="recordList">{children}</div>
  </div>
}

export function Tracker({onSave, ...props}: ComponentProps<typeof JobList> & {onSave: SaveLink}) {
  return <PostingEntry onSave={onSave} compact={!!props.jobs.length}><JobList {...props}/></PostingEntry>
}

export function TrackDialog({title, company, score, onSave}: {
  title: string; company: string; score: number; onSave: SaveLink
}) {
  return <>
    <div className="linkContext">
      <span className="iconbox"><Icon name="briefcase-business" size={21}/></span>
      <div><b>{title || 'From this scan'}</b><small>{[company, score + '% match'].filter(Boolean).join(' · ')}</small></div>
    </div>
    <PostingEntry onSave={onSave}/>
    <div className="tools end"><Action action="trackNoLink">Save from scan without a link</Action></div>
  </>
}
