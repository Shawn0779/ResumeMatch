import {useState} from 'react'
import {Comparison} from './comparison.tsx'
import {useEditor, DraftStatus, EditControls, type EditorProps} from './editor.tsx'
import {Action, ExportTools, Icon, PolishTools, ScoreCard, useSegments} from './shared.tsx'
import type {ScanReport, Suggestion} from '../engine.mts'

type Filter = 'All' | Suggestion['kind']
type Props = EditorProps & {
  report: ScanReport
  before: ScanReport
  originalText: string
  original: number | null
  text: string
  filter: Filter
  phase: 'ready' | 'updating' | 'invalid'
  ai: boolean
}

const filters: Filter[] = ['All', 'Add', 'Remove', 'Improve']

function Suggestions({items, filter}: {items: Suggestion[]; filter: Filter}) {
  const track = useSegments(filter)
  // Actions refer to the original report indices even when the list is filtered.
  const rows = items.map((item, index) => ({item, index})).filter(({item}) => filter === 'All' || item.kind === filter)
  return <>
    <div className="issueFilters" ref={track} role="group" aria-label="Filter suggestions">
      {filters.map(key => <button type="button" key={key} data-act="reviewFilter" data-value={key}
        aria-pressed={filter === key}>{key} {items.filter(item => key === 'All' || item.kind === key).length}</button>)}
    </div>
    <div className="issues">
      {rows.map(({item, index}) => <article className={'issue ' + item.kind} key={index}>
        <div><span>{item.kind}</span><h3>{item.title}</h3></div>
        {item.quote && <blockquote>{item.quote}</blockquote>}
        <p>{item.tip}</p>
        {item.replacement && <p className="afterLine"><Icon name="check" size={16}/>{item.replacement.trim()}</p>}
        <div className="tools">
          <Action action="findIssue" value={index} icon="pencil-line">{item.index < 0 ? 'Edit draft' : 'Show in draft'}</Action>
          {item.replacement !== null && <Action action="fixIssue" value={index} variant="soft">
            {item.replacement ? 'Apply edit' : 'Remove line'}
          </Action>}
        </div>
      </article>)}
      {!rows.length && <p>{filter === 'All'
        ? 'No further suggestions for this scan. Check the final wording and dates before sending.'
        : 'No suggestions in this category. Select All to review the other checks.'}</p>}
    </div>
  </>
}

export function ResumeReview({report, before, originalText, original, text, phase, filter, undo, redo, revision, checkpoint, ai, onDraft}: Props) {
  const editor = useEditor(text, onDraft, revision, checkpoint)
  const [changes, setChanges] = useState(false)
  const feedback = useSegments(changes)
  function jumpTo(target: HTMLElement | null) {
    target?.focus({preventScroll: true})
    target?.scrollIntoView({block: 'start'})
  }
  const {ats} = report
  const pending = phase !== 'ready'
  const status = phase === 'invalid' ? 'Enter 25–40,000 characters and at least four words.'
    : pending ? 'Draft changed · Updating score…'
    : 'ATS estimate · ' + ats.score + '/100 · ' + (original === null ? 'Original' : 'Draft')
  return <>
    <ScoreCard kind="resume" title="Estimated ATS score" score={ats.score} original={original} pending={pending}
      description={ats.hasJob ? 'With job posting' : 'Resume only'}
      metrics={ats.hasJob ? [['Job match', report.score, 100], ['Resume checks', ats.readiness, 100]] : ats.metrics}/>
    <div className="reviewGrid">
      <section className="panel editor reviewEditor">
        <div className="row">
          <h2>Resume draft</h2>
          <div className="tools">
            <Action action="compare" icon="scale">Compare</Action>
            <EditControls undo={undo} redo={redo}/>
          </div>
        </div>
        <div className="row draftState">
          <small id="reviewState" role="status">{status}</small>
          <Action action="reviewDraft" icon="refresh-cw">Rescan draft</Action>
        </div>
        <button type="button" className="reviewJump" aria-controls="advice" onClick={() => jumpTo(feedback.current)}>
          <span>{changes ? 'View changes' : 'View suggestions' + (pending ? '' : ' (' + ats.items.length + ')')}</span><Icon name="chevron-down" size={16}/>
        </button>
        <textarea {...editor.input} spellCheck/>
        {editor.modified && <DraftStatus/>}
        <div className="row"><span id="draftCount" className="meta">{editor.count}</span><ExportTools compact/></div>
        <PolishTools review ai={ai}/>
        <small>Edits are rescored on your device. Your original stays intact.</small>
        <div className="tools">
          {ats.hasJob && <Action action="targetJob" icon="briefcase-business">Change job</Action>}
          <Action action="recheck" icon="file-text">Use draft as original</Action>
        </div>
      </section>
      <section className="panel feedback">
        <div className="row adviceHeader">
          <div className="toggleGroup" ref={feedback} tabIndex={-1} role="group" aria-label="Review panel">
            <button type="button" aria-pressed={!changes} onClick={()=>setChanges(false)}>Suggestions</button>
            <button type="button" aria-pressed={changes} onClick={()=>setChanges(true)}>Live changes</button>
          </div>
          <button type="button" className="reviewJump" aria-controls="draft" onClick={() => jumpTo(editor.field.current)}>
            Back to draft<Icon name="chevron-down" size={16}/>
          </button>
        </div>
        <div id="advice" aria-busy={phase === 'updating'} className={pending ? 'pending' : ''}>
          {changes ? <Comparison inline updating={phase === 'updating'} original={originalText} draft={text} before={before} after={pending ? null : report}/>
            : pending ? <p>{phase === 'invalid' ? 'Add more detail to see suggestions.' : 'Updating suggestions…'}</p>
            : <Suggestions items={ats.items} filter={filter}/>}
        </div>
      </section>
    </div>
  </>
}
