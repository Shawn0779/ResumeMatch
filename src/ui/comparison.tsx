import {useMemo, useState} from 'react'
import {claimHints, compareLines, compareSkills, compareSupport} from '../comparison.mts'
import type {ScanReport} from '../engine.mts'
import {wordLabel} from '../resume-text.mts'
import {Action, Icon} from './shared.tsx'

type Report = Pick<ScanReport, 'ats' | 'score' | 'reqSkills'>
type Props = {updating?: boolean; inline?: boolean; original: string; draft: string; before: Report; after: Report | null}

function Measure({title, before, after}: {title: string; before: number; after: number}) {
  const change = after - before
  return <div className="compareMeasure">
    <span>{title}</span>
    <div role="img" aria-label={'Original ' + before + ', draft ' + after + (change ? ', change ' + (change > 0 ? '+' : '') + change : ', no change')}>
      <span>{before}</span>
      <Icon name="chevron-right" size={16}/>
      <strong>{after}</strong>
      <span className={'scoreChange ' + (change > 0 ? 'up' : change < 0 ? 'down' : '')}>
        {change === 0 ? 'No change' : (change > 0 ? '+' : '−') + Math.abs(change)}
      </span>
    </div>
  </div>
}

function ScoreChanges({before, after}: Pick<Props, 'before' | 'after'>) {
  if (!after) return <p role="status">Finish the draft to compare scores. It needs at least four words and 25 characters.</p>
  const {gained, lost} = compareSkills(before.reqSkills, after.reqSkills)
  const {demonstrated, removed} = compareSupport(before.reqSkills, after.reqSkills)
  return <>
    <div className="compareMeasures" role="group" aria-label="Original and draft scores out of 100">
      <Measure title="ATS estimate" before={before.ats.score} after={after.ats.score}/>
      {after.ats.hasJob && <Measure title="Job match" before={before.score} after={after.score}/>}
    </div>
    {[gained, lost, demonstrated, removed].some(group=>group.length) && <div className="skillChanges">
      {gained.length > 0 && <p><b>Newly matched</b> {gained.join(', ')}</p>}
      {demonstrated.length > 0 && <p><b>Now shown in use</b> {demonstrated.join(', ')}</p>}
      {removed.length > 0 && <p><b>Example removed</b> {removed.join(', ')}</p>}
      {lost.length > 0 && <p><b>No longer matched</b> {lost.join(', ')}</p>}
    </div>}
  </>
}

function TextColumn({side, name, changesOnly}: {
  side: ReturnType<typeof compareLines>['before']; name: 'Original' | 'Draft'; changesOnly: boolean
}) {
  const original = name === 'Original'
  const lines = changesOnly ? side.rows.filter(row => row.changed) : side.rows
  return <section>
    <h3>{name}</h3>
    <small>{side.count} {original ? 'removed or replaced' : 'new or revised'}</small>
    <div className="compareText" role="region" aria-label={name + ' lines'} tabIndex={0} key={String(changesOnly)}>
      {lines.length ? lines.map(({text, changed}, i) =>
        changed ? <mark key={i}>{text}{i + 1 < lines.length && '\n'}</mark> : text + (i + 1 < lines.length ? '\n' : ''))
        : <span>{original ? 'No lines removed.' : 'No lines added.'}</span>}
    </div>
  </section>
}

export function Comparison({original, draft, before, after, inline = false, updating = false}: Props) {
  const diff = useMemo(() => compareLines(original, draft), [original, draft])
  const hasChanges = !!(diff.before.count || diff.after.count)
  const [only, setChangesOnly] = useState(inline || hasChanges)
  if (updating) return <p>Updating changes…</p>
  const changesOnly = only && hasChanges
  const warning = claimHints(original, draft)
  return <div className={inline ? 'comparison liveComparison' : 'comparison'}>
    <ScoreChanges before={before} after={after}/>
    {warning && <p className="claimHint">{warning}</p>}
    {hasChanges ? <div className="compareOptions">
      <span>{wordLabel(draft)} in draft</span>
      <button type="button" aria-pressed={changesOnly} className="link" onClick={() => setChangesOnly(!changesOnly)}>
        <Icon name={changesOnly ? 'check' : 'list-filter'} size={16}/>Changes only
      </button>
    </div> : <p>{original === draft ? 'The draft matches your original resume.' : 'Only line order or spacing changed.'}</p>}
    <div className="compareGrid" data-changes-only={changesOnly}>
      <TextColumn side={diff.before} name="Original" changesOnly={changesOnly}/>
      {(!inline || hasChanges) && <TextColumn side={diff.after} name="Draft" changesOnly={changesOnly}/>}
    </div>
    {!inline && <div className="tools end"><Action action="close" variant="primary">Back to editor</Action></div>}
  </div>
}
