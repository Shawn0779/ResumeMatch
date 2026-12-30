import type {Version} from '../workspace-data.mts'
import {useEffect, useRef, useState} from 'react'
import {Comparison} from './comparison.tsx'
import type {ScanReport} from '../engine.mts'
import {validResume, wordLabel} from '../resume-text.mts'
import {Action, Icon} from './shared.tsx'
import {ApplicationDownload, type DownloadPair} from './application-download.tsx'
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

export function SaveVersion({name, location, rename, onSave}: {
  rename?: boolean
  name: string; location: string; onSave: (name: string) => string | void
}) {
  const [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  return <>
    {!rename && <p>Save a snapshot of the resume text, job description and drafts {location}.</p>}
    <form id="saveVer" onSubmit={event => {
      event.preventDefault()
      const name = field.current?.value.trim()
      if (name) {
        const message = onSave(name)
        if (message) setError(message)
      }
    }}>
      <label>Version name
        <input ref={field} className="input" type="text" id="versionName" defaultValue={name} required
          pattern=".*\S.*" title="Enter a version name" maxLength={160} placeholder="Name your version"/>
      </label>
      {error && <p role="alert" className="error on">{error}</p>}
      <div className="tools end">
        <Action action="close" variant="btn">Cancel</Action>
        <button type="submit" className="primary">{rename ? 'Save changes' : 'Save version'}</button>
      </div>
    </form>
  </>
}

type Download = (text: string, filename: string) => void

export function VersionPreview({version: v, date, onDownload, onPair}: {version: Version; date: string; onDownload: Download; onPair: DownloadPair}) {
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
    <ApplicationDownload resume={draft ?? v.r} original={draft===null ? undefined : v.r}
      letter={v.drafts.letter?.text} onDownload={onPair}/>
    {docs.map(([title, text], i) => <details key={title} open={i === 0}>
      <summary>{title}<Icon name="chevron-down"/></summary>
      <div className="pre">{text || 'This draft is empty.'}</div>
    </details>)}
  </div>
}

type CompareProps = {
  versions: Pick<Version,'name'|'r'|'j'|'drafts'>[]
  scan: (resume:string, job:string, done:(result:ScanReport)=>void, fail:(error:string)=>void)=>void
  stop: ()=>void
}

export function VersionComparison({versions,scan,stop}: CompareProps) {
  const [[a,b],pair] = useState<[number,number]>([1,0])
  const [target,setTarget] = useState(()=>versions.slice(0,2).findIndex(v=>v.j?.trim()))
  const postings = new Map<string,number>()
  versions.forEach(({j},i)=>{ if (j?.trim() && !postings.has(j)) postings.set(j,i) })
  const job = versions[target]?.j || ''
  function side(i:number, name:string) {
    const v = versions[i]!
    const draft = v.drafts?.rewrite?.text
    const revised = draft != null && draft !== v.r
    const use = revised && validResume(draft)
    const text = use ? draft : v.r
    return {text, label:name+' · '+v.name, field:<label>Version {name}
      <select aria-label={'Version '+name} value={i} onChange={e=>{
        const n = Number(e.target.value)
        if (n === a || n === b) pair([b,a])
        else pair(i === a ? [n,b] : [a,n])
      }}>
        {versions.map((version,index)=><option key={index} value={index}>{version.name}</option>)}
      </select>
      <small>{use ? 'Draft' : revised ? 'Draft incomplete, using original' : 'Original'} · {wordLabel(text)}</small>
    </label>}
  }
  const left = side(a,'A'), right = side(b,'B')
  return <div className="versionCompare">
    <div className="gr2">{left.field}{right.field}</div>
    <label>Score both against
      <select value={target} onChange={e=>setTarget(Number(e.target.value))}>
        <option value={-1}>Resume checks only</option>
        {[...postings.values()].map(i=><option key={i} value={i}>Job · {versions[i]!.name}</option>)}
      </select>
    </label>
    <div className="row">
      <small>Both scores use the same checks. Nothing is saved.</small>
      <button className="btn" type="button" onClick={()=>pair([b,a])}>Swap A and B</button>
    </div>
    <VersionResults key={a+':'+b+':'+target}
      labels={[left.label,right.label]} a={left.text} b={right.text} job={job} scan={scan} stop={stop}/>
  </div>
}

// One job context, two scans. Discard partial results when either selection
// changes so no saved score or stale worker can leak into the comparison.
function VersionResults({a,b,job,labels,scan,stop}: Omit<CompareProps,'versions'> & {
  a:string; b:string; job:string; labels:[string,string]
}) {
  const [result,setResult] = useState<[ScanReport,ScanReport]>()
  const [error,setError] = useState('')
  useEffect(()=>{
    let running = true
    const fail = (message:string) => {
      if (running) setError(message)
      running = false
    }
    scan(a,job,before=>{
      if (!running) return
      function finish(after:ScanReport) {
        if (running) setResult([before,after])
        running = false
      }
      if (a === b) finish(before)
      else scan(b,job,finish,fail)
    },fail)
    return () => {
      if (running) { running = false; stop() }
    }
  },[a,b,job,scan,stop])
  return result ? <Comparison original={a} draft={b} before={result[0]} after={result[1]} labels={labels}/>
    : <p role="status">{error || 'Comparing resumes…'}</p>
}
