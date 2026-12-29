import type {Job, Version} from '../workspace-data.mts'
import {VersionInfo} from './versions.tsx'
import {useRef, useState, type ReactNode} from 'react'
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
  board: boolean
  onMove: (id: string, stage: string) => void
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
        <select className="stage" aria-label={'Stage for ' + title} data-id={job.id} key={job.stage} defaultValue={job.stage}>
          {stages.map(stage => <option key={stage}>{stage}</option>)}
        </select>
        <Action action="editJob" variant="btn" icon="pen-line" value={job.id}>Edit</Action>
      </div>
    </div>
    {job.notes && <p>{job.notes}</p>}
    {(job.next || version || link) && <div className="tools lower">
      {job.next && <small className="cap"><Icon name="calendar-clock" size={16}/>Follow up {formatDate(job.next)}</small>}
      {job.next && job.stage!=='Closed' && <Action action="calendar" value={job.id} icon="calendar-days">Export to calendar</Action>}
      {version && <Action action="viewV" value={version.id} icon="file-text">View resume</Action>}
      {url && link && <a className="link" {...link}>Open posting · {simpleHost(url)}</a>}
    </div>}
  </div>
}

type BoardProps = Pick<JobListProps, 'onMove' | 'stages' | 'jobs' | 'formatDate'> & {byId: Map<string, Version>}

function Board({jobs, stages, byId, onMove, formatDate}: BoardProps) {
  // Only this board's live drag can move a card. Never accept IDs from a URL or external drop.
  const moving = useRef('')
  const [hover, setHover] = useState('')
  function stop() { moving.current = ''; setHover('') }
  const columns = [...new Set([...stages,...jobs.map(job=>job.stage)])]
  return <>
    <p className="boardHint">Drag a card to a stage or choose a stage on the card.</p>
    <div className="boardGrid">
      {columns.map(stage => {
        const group = jobs.filter(job => job.stage === stage)
        return <section key={stage} className={'lane' + (hover === stage ? ' over' : '')} aria-label={stage}
          onDragOver={event => {
            if (!moving.current || !stages.includes(stage)) return
            event.preventDefault()
            event.stopPropagation()
            event.dataTransfer.dropEffect = 'move'
            setHover(stage)
          }}
          onDragLeave={event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setHover('')
          }}
          onDrop={event => {
            if (!moving.current) return
            event.preventDefault()
            event.stopPropagation()
            const id = moving.current
            stop()
            if (stages.includes(stage)) onMove(id,stage)
          }}>
          <h2>{stage} <span>{group.length}</span></h2>
          {group.map(job => {
            const link = postingURL(job.url)
            const version = job.ver ? byId.get(job.ver) : null
            return <article key={job.id} className="boardCard" data-record={job.id} draggable
              onDragStart={event => {
                moving.current = job.id
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('application/x-resumematch-job','move')
              }} onDragEnd={stop}>
              <div className="row"><small>{job.company || job.source || formatDate(job.date)}</small>
                <button type="button" className="link" data-act="editJob" data-value={job.id} aria-label={'Edit ' + job.title}>
                  <Icon name="pen-line" size={16}/>
                </button>
              </div>
              <h3>{link ? <a className="postingTitle" href={link.href} target="_blank" rel="noopener noreferrer" draggable={false}>{job.title}</a> : job.title}</h3>
              {job.score != null && <strong>{job.score}{version && !version.j.trim() ? '/100 ATS' : '% match'}</strong>}
              {job.next && <small>Follow up {formatDate(job.next)}</small>}
              {version && <Action action="viewV" value={version.id} icon="file-text">Resume</Action>}
              <select className="stage" data-id={job.id} defaultValue={job.stage} aria-label={'Stage for ' + job.title}>
                {!stages.includes(stage) && <option disabled>{stage}</option>}
                {stages.map(key => <option key={key}>{key}</option>)}
              </select>
            </article>
          })}
          {!group.length && <div className="laneBlank">{hover === stage ? 'Drop here' : 'No jobs'}</div>}
        </section>
      })}
    </div>
  </>
}

export function JobList({jobs, stages, filter, recent, search, versions, onSearch, formatDate, board, onMove}: JobListProps) {
  const [query, setQuery] = useState(search)
  const needle = query.trim().toLowerCase()
  const visible = jobs.filter(job => (filter === 'All' || job.stage === filter)
    && [job.title, job.company, job.source, job.url].join(' ').toLowerCase().includes(needle))
  const byId = new Map(versions.map(v => [v.id, v]))
  return <>
    <div className="jobView row">
      <div className="toggleGroup" role="group" aria-label="Job tracker view">
        <button type="button" data-act="jobView" data-value="list" aria-pressed={!board}><Icon name="list"/>List</button>
        <button type="button" data-act="jobView" data-value="board" aria-pressed={board}><Icon name="panels-top-left"/>Board</button>
      </div>
      {!!jobs.length && <Search id="find" label="Search jobs" hint="Search by role, company or link" value={query}
        update={value => {setQuery(value); onSearch(value)}}/>}
    </div>
    {!board && !!jobs.length && <div className="counts" role="group" aria-label="Filter jobs by stage">
      {['All', ...stages].map(stage => <button type="button" key={stage} data-act="filter" data-value={stage}
        aria-pressed={filter === stage} className={filter === stage ? 'selected' : ''}>
        <span>{stage}</span><b>{stage === 'All' ? jobs.length : jobs.filter(job => job.stage === stage).length}</b>
      </button>)}
    </div>}
    <div id="entries" aria-live="polite">
      {board && (visible.length > 0 || !needle) ? <Board stages={stages} jobs={visible} onMove={onMove} byId={byId} formatDate={formatDate}/>
        : !jobs.length ? <Empty icon="briefcase-business" title="No jobs saved yet"
          description="Paste a job link above or choose Add manually to start your list."/>
        : visible.length ? visible.map(job => <JobCard key={job.id} job={job} recent={job.id === recent}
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
