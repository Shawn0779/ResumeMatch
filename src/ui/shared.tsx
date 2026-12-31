import {createContext, useContext, useLayoutEffect, useRef, type CSSProperties, type ReactNode} from 'react'
import {tabSlider, type TabSpring} from './tab-slider.mts'
import type {scoreMatch} from '../scoring.mts'

// These controls can switch without a workspace render. Keep a single
// controller alive across React updates, and dispose it when the strip leaves.
export const SpringContext = createContext<TabSpring | undefined>(undefined)
export function useSegments(choice: string | boolean) {
  const spring = useContext(SpringContext)
  const element = useRef<HTMLDivElement>(null)
  const controller = useRef<ReturnType<typeof tabSlider>>(undefined)
  useLayoutEffect(() => {
    const slider = tabSlider(element.current!, spring)
    controller.current = slider
    return () => slider.dispose()
  },[spring])
  useLayoutEffect(() => controller.current?.sync(), [choice])
  return element
}

export type Icons = Record<string, string>
export const IconPaths = createContext<Icons>({})

export function Icon({name, size = 18}: {name: string; size?: number}) {
  // Only the bundled Lucide paths use raw markup. Resume and job text are plain JSX text.
  const path = useContext(IconPaths)[name]
  return <svg aria-hidden="true" className="i" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
    dangerouslySetInnerHTML={{__html: path ?? ''}}/>
}

type Command = 'schedule' | 'lab' | 'follow' | 'offers' | 'close' | 'upload' | 'text' | 'removeText' | 'clearJob' | 'paste' | 'backToStudio' | 'reset' | 'demo'
  | 'edit' | 'track' | 'trackNoLink' | 'save' | 'editJob' | 'calendar' | 'allJobs' | 'nav' | 'renameV' | 'viewV' | 'compareVersions' | 'restore' | 'delV'
  | 'learn' | 'scoreDetails' | 'print' | 'tool' | 'refresh' | 'practice' | 'undoDraft'
  | 'copy' | 'download' | 'printDraft' | 'polish' | 'generate' | 'suggestRewrite' | 'recheck'
  | 'targetJob' | 'reviewDraft' | 'compare' | 'findIssue' | 'fixIssue' | 'builder' | 'format' | 'readiness' | 'manualJob' | 'board'

type ActionProps = {
  action: Command
  icon?: string
  value?: string | number
  variant?: 'btn' | 'link' | 'soft' | 'primary' | 'link red'
  children: ReactNode
}

// The rest of the application handles these commands through one document listener.
export function Action({action, icon, variant = 'link', value, children}: ActionProps) {
  return <button type="button" className={variant} data-act={action} data-value={value}>
    {icon && <Icon name={icon}/>}{children}
  </button>
}

export function ExportTools({compact = false}: {compact?: boolean}) {
  const variant = compact ? 'link' : 'btn'
  return <div className="tools">
    {compact && <Action action="format" icon="type">Format</Action>}
    <Action action="copy" icon="copy" variant={variant}>Copy</Action>
    <Action action="download" icon="file-down" variant={variant}>DOCX</Action>
    <Action action="printDraft" icon="printer" variant={variant}>Print</Action>
  </div>
}

export function PolishTools({review = false, ai}: {review?: boolean; ai: boolean}) {
  return <div className="tools">
    {review && <Action action="suggestRewrite" icon="wand-sparkles" variant="primary">Suggest rewrite</Action>}
    <Action action="polish" icon={review ? 'sparkles' : 'wand-sparkles'} variant={review ? 'soft' : 'primary'}>Polish draft</Action>
    {ai && <Action action="generate" icon="sparkles" variant="soft">AI polish</Action>}
  </div>
}

type ScoreProps = ReturnType<typeof scoreMatch> & {
  kind: 'match' | 'resume'
  original: number | null
  title: string
  description: string
  pending?: boolean
}

export function ScoreCard({kind, title, score, metrics, original, description, pending}: ScoreProps) {
  const ats = kind === 'resume'
  const delta = score - (original ?? score)
  return <section id={ats ? 'atsScore' : undefined} aria-label={ats ? 'Resume score' : 'Job match score'}
    aria-busy={pending} className={'panel scorepanel' + (pending ? ' outdated' : '')}>
    <div className="overall">
      <div className="ring" style={{'--pct': score + '%'} as CSSProperties}>
        <div><strong>{score}</strong><small>/100</small></div>
      </div>
      <div>
        <h2>{title}</h2>
        {(!ats || original === null) && <p>{description}</p>}
        {original !== null && <p>{!ats && 'Draft · '}<span className={'scoreChange ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '')}>
          {delta > 0 ? '+' : ''}{delta} from original ({original})
        </span></p>}
        <button type="button" className="link scoreDetails" data-act="scoreDetails" disabled={pending}>
          <Icon name="chart-no-axes-column" size={17}/>Review my score
        </button>
      </div>
    </div>
    <div className="bars">
      {metrics.map(([label, value, weight]) => <div key={label} className="baritem">
        <span>{label}</span>
        <div><div style={{width: (ats ? 100 * value / weight : value) + '%'}}/></div>
        <b>{ats ? value + '/' + weight : value + '%'}</b>
      </div>)}
    </div>
  </section>
}
