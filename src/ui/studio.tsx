import {useState, type ReactNode} from 'react'
import {Action, Icon} from './shared.tsx'

export const studioName = 'Match Studio'
export const choices = [
  ['match', 'chart-column', 'Match report', 'Match'],
  ['rewrite', 'file-pen-line', 'Resume review', 'Resume'],
  ['letter', 'mail', 'Cover letter', 'Letter'],
  ['interview', 'messages-square', 'Interview prep', 'Interview'],
  ['improve', 'lightbulb', 'Action plan', 'Plan']
] as const
export type Tool = typeof choices[number][0]

const pages = [
  ['scan', 'wand-sparkles', studioName],
  ['dashboard', 'layout-grid', 'Dashboard'],
  ['jobs', 'briefcase-business', 'Job tracker'],
  ['history', 'history', 'Versions']
] as const
export type Page = typeof pages[number][0] | 'studio'

export function pageTitle(page: Page, tool: Tool) {
  if (page === 'scan') return 'Free Resume Scanner and Job Match | ResumeMatch'
  const section = page === 'studio' ? studioName + ' · ' + choices.find(([key]) => key === tool)?.[2]
    : pages.find(([key]) => key === page)?.[2]
  return 'ResumeMatch · ' + section
}

export function Navigation({page}: {page: Page}) {
  const current = page === 'studio' ? 'scan' : page
  return <>{pages.map(([key, icon, title]) =>
    <button type="button" key={key} aria-label={title} data-act="nav" data-value={key} aria-current={current === key ? 'page' : undefined}>
      <Icon name={icon}/><span>{title}</span>
    </button>)}</>
}

type Memory = {active: boolean; location: string}

function RememberScan({active, location}: Memory) {
  return <div className="memoryLine">
    <Icon name="bookmark"/>
    <div>{active ? 'Remembering this scan' : 'Remember this scan'}
      <small>{active ? 'Reopens at sign-in. Draft edits save automatically.'
        : 'Save this comparison and draft edits ' + location + '. Reopen it at sign-in.'}</small>
    </div>
    <button type="button" className="memorySwitch" role="switch" aria-label="Remember this scan"
      aria-checked={active} data-act="rememberScan"><span/></button>
  </div>
}

export type StudioProps = {
  tool: Tool
  sample: boolean
  hasJob: boolean
  context: string
  usingOriginal: boolean
  memory: Memory | null
}

export function Studio({tool, sample, hasJob, context, usingOriginal, memory, children}: StudioProps & {children: ReactNode}) {
  const [expanded, setExpanded] = useState(false)
  const layout = tool === 'match' ? 'report' : tool === 'rewrite' ? 'reviewPage' : 'writingPage'
  return <div className={'page studioPage ' + layout}>
    <div className="pageTop row">
      <div className="studioIdentity">
        <div className="studioTitle">
          <h1>{studioName}{sample && <small>Sample</small>}</h1>
          <button type="button" className="btn moreActions" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Less' : 'More'}<Icon name="chevron-down" size={15}/>
          </button>
        </div>
        <div className="contextLine">
          <span id="studioContext">{context}</span>
          <Action action="edit" icon="pencil-line">Edit inputs</Action>
          <Action action="lab" icon="chart-no-axes-column">Match Lab</Action>
        </div>
      </div>
      <div className="tools">
        <Action action="readiness" icon="list-checks" variant="soft">Before you apply</Action>
        <Action action="reset" icon="plus" variant="btn">New scan</Action>
        {hasJob ? <Action action="track" icon="briefcase-business" variant="btn">Track job</Action>
          : <Action action="targetJob" icon="briefcase-business" variant="btn">Add job posting</Action>}
        <Action action="save" icon="bookmark" variant="primary">Save version</Action>
      </div>
    </div>
    <div className="studioTools panel" role="group" aria-label={studioName + ' tools'}>
      {choices.map(([key, icon, label, short]) => (key !== 'match' || hasJob) &&
        <button type="button" key={key} data-act="tool" data-value={key} aria-label={label} aria-pressed={tool === key}>
          <Icon name={icon} size={19}/><span>{label}</span><span className="compact">{short}</span>
        </button>)}
    </div>
    {memory && <RememberScan {...memory}/>}
    {usingOriginal && <p className="studioNotice" role="status">
      This tool is using your original resume. Finish the draft in Resume review to use your edits.
    </p>}
    <div id="studioBody" key={tool}>{children}</div>
  </div>
}
