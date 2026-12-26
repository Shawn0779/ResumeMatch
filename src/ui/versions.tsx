import type {Version} from '../workspace-data.mts'
import {useRef} from 'react'
import {validResume, wordLabel} from '../resume-text.mts'
import {Action, Icon} from './shared.tsx'
import {choices} from './studio.tsx'

function revision(v: Version) {
  const text = v.drafts?.rewrite?.text
  return typeof text === 'string' && text !== v.r ? text : null
}

export function VersionInfo({version: v, date}: {version: Version; date: string}) {
  const draft = revision(v)
  const label = draft === null ? wordLabel(v.r) : validResume(draft) ? wordLabel(draft) + ' in draft'
    : wordLabel(v.r) + ' in original · Draft incomplete'
  return <small>
    {v.remember && 'Reopens on sign-in · '}{date}
    {v.score != null && <> · {v.score}/100 {v.j.trim() ? 'match' : 'ATS estimate'}</>} · {label}
  </small>
}

export function SaveVersion({name, location, onSave}: {
  name: string; location: string; onSave: (name: string) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  return <>
    <p>Save a snapshot of the resume text, job description and drafts {location}.</p>
    <form id="saveVer" onSubmit={event => {
      event.preventDefault()
      const name = field.current?.value.trim()
      if (name) onSave(name)
    }}>
      <label>Version name
        <input ref={field} className="input" type="text" id="versionName" defaultValue={name} required
          pattern=".*\S.*" title="Enter a version name" maxLength={160} placeholder="Name your version"/>
      </label>
      <div className="tools end">
        <Action action="close" variant="btn">Cancel</Action>
        <button type="submit" className="primary">Save version</button>
      </div>
    </form>
  </>
}

type Download = (text: string, filename: string) => void

export function VersionPreview({version: v, date, onDownload}: {version: Version; date: string; onDownload: Download}) {
  const draft = revision(v)
  const docs: [string, string][] = [[draft === null ? 'Resume' : 'Original resume', v.r]]
  if (draft !== null) {
    const row: [string, string] = ['Resume draft', draft]
    if (validResume(draft)) docs.unshift(row)
    else docs.push(row)
  }
  if (v.j.trim()) docs.push(['Job description', v.j])
  for (const [key, , title] of choices) {
    if (key === 'match') continue
    const text = v.drafts?.[key]?.text
    if (key !== 'rewrite' && text) docs.push([title, text])
  }
  return <div className="versionPreview">
    <VersionInfo version={v} date={date}/>
    <div className="tools versionActions">
      {draft?.trim() && <button className="soft" type="button" onClick={() => onDownload(draft, 'resume-draft')}>
        <Icon name="file-down"/>Download draft
      </button>}
      <button className="btn" type="button" onClick={() => onDownload(v.r, draft === null ? 'resume' : 'resume-original')}>
        <Icon name="download"/>{draft === null ? 'Download resume' : 'Download original'}
      </button>
      <Action action="restore" icon="history" variant="primary" value={v.id}>Restore version</Action>
    </div>
    {docs.map(([title, text], i) => <details key={title} open={i === 0}>
      <summary>{title}<Icon name="chevron-down"/></summary>
      <div className="pre">{text || 'This draft is empty.'}</div>
    </details>)}
  </div>
}
