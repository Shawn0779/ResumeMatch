import type {Job, Version} from '../workspace-data.mts'
import {VersionInfo} from './versions.tsx'
import {useState, type ReactNode} from 'react'
import {postingURL, simpleHost} from '../job-links.mts'
import {Action, Icon} from './shared.tsx'

type DateLabel = (date: string) => string

function Empty({icon, title, description, children}: {
  icon: string; title: string; description: string; children?: ReactNode
}) {
  return <div className="panel empty">
    <span className="iconbox"><Icon name={icon} size={21}/></span>
    <h2>{title}</h2><p>{description}</p>
    {children && <div className="tools">{children}</div>}
  </div>
}

function Search({id, label, hint, value, update}: {
  id: string; label: string; hint: string; value: string; update: (text: string) => void
}) {
  return <div className="search">
    <Icon name="search"/>
    <input className="input" type="search" aria-label={label} id={id} placeholder={hint}
      value={value} onInput={event => update(event.currentTarget.value)}/>
  </div>
}

type JobListProps = {
  jobs: Job[]
  stages: string[]
  filter: string
  search: string
  recent?: string
  versions: Version[]
  formatDate: DateLabel
  onSearch: (value: string) => void
}

function JobCard({job, recent, stages, version, formatDate}: {
  job: Job; recent: boolean; stages: string[]; version?: Version; formatDate: DateLabel
}) {
  const url = postingURL(job.url)
  const who = job.company || job.source || (url && simpleHost(url)) || 'From your scan'
  const title = job.title || 'Job posting'
  const link = url ? {href: url.href, target: '_blank', rel: 'noopener noreferrer'} : null
  return <div className={'panel record' + (recent ? ' recent' : '')} data-record={job.id}>
    <div className="row">
      <div className="jobhead">
        <span className="company">{job.company ? who.charAt(0).toUpperCase() : <Icon name="briefcase-business" size={21}/>}</span>
        <div>
          <h3>{link ? <a className="postingTitle" {...link}>{title}</a> : title}</h3>
          <small>{who} · {formatDate(job.date)} {typeof job.score === 'number' && '· ' + job.score + (version && !version.j?.trim() ? '/100 ATS estimate' : '% match')}</small>
        </div>
      </div>
      <div className="tools">
        <select className="stage" aria-label={'Stage for ' + title} data-id={job.id} defaultValue={job.stage}>
          {stages.map(stage => <option key={stage}>{stage}</option>)}
        </select>
        <Action action="editJob" variant="btn" icon="pen-line" value={job.id}>Edit</Action>
      </div>
    </div>
    {job.notes && <p>{job.notes}</p>}
    {(job.next || version || link) && <div className="tools lower">
      {job.next && <small className="cap"><Icon name="calendar-clock" size={16}/>Follow up {formatDate(job.next)}</small>}
      {version && <Action action="viewV" value={version.id} icon="file-text">View resume</Action>}
      {url && link && <a className="link" {...link}>Open posting · {simpleHost(url)}</a>}
    </div>}
  </div>
}

export function JobList({jobs, stages, filter, recent, search, versions, onSearch, formatDate}: JobListProps) {
  const [query, setQuery] = useState(search)
  if (!jobs.length) return <Empty icon="briefcase-business" title="No jobs saved yet"
    description="Your first link will appear here with its stage set to Saved."/>
  const needle = query.trim().toLowerCase()
  const visible = jobs.filter(job => (filter === 'All' || job.stage === filter)
    && [job.title, job.company, job.source, job.url].join(' ').toLowerCase().includes(needle))
  const byId = new Map(versions.map(v => [v.id, v]))
  return <>
    <div className="counts" role="group" aria-label="Filter jobs by stage">
      {['All', ...stages].map(stage => <button type="button" key={stage} data-act="filter" data-value={stage}
        aria-pressed={filter === stage} className={filter === stage ? 'selected' : ''}>
        <span>{stage}</span><b>{stage === 'All' ? jobs.length : jobs.filter(job => job.stage === stage).length}</b>
      </button>)}
    </div>
    <Search id="find" label="Search jobs" hint="Search by role, company or link" value={query}
      update={value => {setQuery(value); onSearch(value)}}/>
    <div id="entries" aria-live="polite">
      {visible.length ? visible.map(job => <JobCard key={job.id} job={job} recent={job.id === recent}
        stages={stages} version={job.ver ? byId.get(job.ver) : undefined} formatDate={formatDate}/>)
        : <Empty icon="search" title="No matching jobs" description="Try another search term or stage.">
            <Action action="allJobs" variant="btn" icon="rotate-ccw">Clear filters</Action>
          </Empty>}
    </div>
  </>
}

export function Versions({versions, formatDate}: {versions: Version[]; formatDate: DateLabel}) {
  const [query, setQuery] = useState('')
  if (!versions.length) return <Empty icon="history" title="No versions saved yet"
    description="After a scan, choose Save version to keep the job description, resume and drafts together.">
    <Action action="nav" variant="primary" value="scan" icon="wand-sparkles">Open Match Studio</Action>
  </Empty>
  const needle = query.trim().toLowerCase()
  const visible = versions.filter(v => [v.name, v.details?.title, v.details?.company].join(' ').toLowerCase().includes(needle))
  return <>
    {versions.length > 1 && <Search id="findVersion" label="Search versions" hint="Search by version, role or company"
      value={query} update={setQuery}/>}
    <div aria-live="polite">
      {visible.map(v => <div key={v.id} className="panel saved row">
        <div className="cap">
          <span className="iconbox"><Icon name="file-clock" size={21}/></span>
          <div>
            <h3>{v.name}</h3>
            <VersionInfo version={v} date={formatDate(v.date)}/>
          </div>
        </div>
        <div className="tools">
          <Action action="viewV" icon="eye" variant="btn" value={v.id}>View</Action>
          <Action action="restore" icon="rotate-ccw" variant="soft" value={v.id}>Restore</Action>
          <Action action="delV" icon="trash-2" variant="link red" value={v.id}>Delete</Action>
        </div>
      </div>)}
      {!visible.length && <Empty icon="search" title="No matching versions" description="Try a different name, role or company.">
        <button type="button" className="btn" onClick={() => setQuery('')}><Icon name="rotate-ccw"/>Clear search</button>
      </Empty>}
    </div>
  </>
}
