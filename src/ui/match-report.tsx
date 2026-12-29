import {createContext, useContext, useState} from 'react'
import {Icon, ScoreCard, Action} from './shared.tsx'
import {RelatedExperience, localInput, useRelatedExamples, type LocalCheck} from './related-experience.tsx'
import type {ScanReport} from '../engine.mts'
import type {Recommendation} from '../writing.mts'

type Props = {
  report: ScanReport
  originalScore: number | null
  examples: string[] | null
  priorities: Recommendation[]
  onLocate: ((line: string) => void) | null
}

const Locate = createContext<Props['onLocate']>(null)
function ShowInDraft({line}: {line: string}) {
  const locate = useContext(Locate)
  return locate && <button type="button" className="link locateEvidence" onClick={() => locate(line)}>
    <Icon name="pencil-line" size={15}/>Show in draft
  </button>
}

function ScoreSummary({report, originalScore}: Pick<Props, 'report' | 'originalScore'>) {
  const {score, reqSkills, metrics} = report
  const description = reqSkills.length
    ? reqSkills.filter(skill => skill.hit).length + ' of ' + reqSkills.length + ' skills found'
    : 'Based on the text provided'
  return <ScoreCard kind="match" score={score} metrics={metrics} original={originalScore}
    title={score >= 80 ? 'Strong match' : score >= 55 ? 'Partial match' : 'Room to grow'}
    description={description}/>
}

type Focus = 'All' | 'Needs review' | 'Required' | 'Preferred'

function Evidence({report: {evidence: items, seniority}, check}: {report: ScanReport; check: LocalCheck}) {
  const [focus, setFocus] = useState<Focus>('All')
  const [cell, setCell] = useState('')
  const rows = items.map((item, index) => ({item, index}))
  const groups = {
    'All': rows,
    'Needs review': rows.filter(({item}) => item.status !== 'Strong'),
    'Required': rows.filter(({item}) => item.priority === 'Required'),
    'Preferred': rows.filter(({item}) => item.priority === 'Preferred')
  }
  const options = (['Needs review', 'Required', 'Preferred'] as const)
    .filter(key => groups[key].length && groups[key].length < rows.length)
  const priorities = ['Required','General','Preferred'] as const
  const coverage = ['Strong','Partial','Gap'] as const
  const lines = new Map<string,number>()
  for (const {example} of items) if (example) lines.set(example,1+(lines.get(example) || 0))
  const current = rows.filter(({item})=>item.priority+' · '+item.status===cell)
  const activeCell = current.length ? cell : ''
  const shown = activeCell ? current : groups[focus]
  const pairs = new Map(check?.state.status === 'ready'
    ? check.state.matches.map(pair => [pair.requirement, pair]) : [])
  const visible = shown.filter(({index}) => pairs.has(index)).length
  return <section className="panel evidence">
    <div className="row requirementCount">
      <h2>Requirement breakdown</h2>
      <span className="meta" role="status">{shown.length} of {items.length} shown</span>
    </div>
    <p>{items.length
      ? 'Compare each requirement with the closest line in your resume. Check that the details agree.'
      : 'No specific requirements found. Add a posting with responsibilities or qualifications.'}</p>
    {seniority && <div className="roleLevel">
      <div><b>{seniority.target} role</b>
        {seniority.resume ? <p>Resume title · {seniority.resume.line}</p> : <p>No clear level in your resume titles.</p>}
        <small>Title wording only. This does not change your score.</small></div>
      {seniority.resume && <ShowInDraft line={seniority.resume.line}/>}
    </div>}
    {rows.length>1 && <details className="coverage">
      <summary>Evidence map <Icon name="chevron-down" size={16}/></summary>
      <p>Choose a count to see which requirements have strong, partial or missing support. Review required gaps first.</p>
      <table aria-label="Evidence by priority">
        <thead><tr><th scope="col">Priority</th>{coverage.map(status=><th scope="col" key={status}>{status}</th>)}</tr></thead>
        <tbody>{priorities.filter(key=>items.some(i=>i.priority===key)).map(key=>
          <tr key={key}><th scope="row">{key}</th>{coverage.map(status=>{
            const count=items.filter(i=>i.priority===key && i.status===status).length
            const label=key+' · '+status
            return <td key={status}>{count ? <button type="button" className={status}
              aria-label={label+' · '+count} aria-pressed={activeCell===label}
              onClick={()=>{setFocus('All');setCell(activeCell===label?'':label)}}>{count}</button> : 0}</td>
          })}</tr>)}</tbody>
      </table>
    </details>}
    {activeCell && <button type="button" className="link" onClick={()=>setCell('')}>{activeCell} · Clear filter</button>}
    {options.length > 0 && <div className="evidenceHeader evidenceFilters" role="group" aria-label="Filter requirements">
      {options.map(key => <button key={key} type="button" className="link" aria-pressed={focus === key}
        onClick={() => {setCell('');setFocus(focus === key ? 'All' : key)}}>
        {focus === key && <Icon name="check" size={15}/>}{key} ({groups[key].length})
      </button>)}
    </div>}
    {check && <RelatedExperience check={check} visible={visible}/>}
    {shown.map(({item, index}, i) => {
      const pair = pairs.get(index)
      const extra = pair && check?.input.examples[pair.example]
      const time = item.duration
      return <details className="requirement" key={index} open={i < 2}>
        <summary>
          <span className={'tag ' + item.status}>{item.status}</span>
          <span className="requirementText">
            {item.priority !== 'General' && <small className={'priority ' + item.priority}>{item.priority}</small>}
            {item.need}
            {time && <small className="timeCheck">{time.summary}</small>}
            {extra && <small className="extraMark">Related example</small>}
          </span>
          <Icon name="chevron-down"/>
        </summary>
        <div className="example">
          {item.example
            ? <><b>Closest resume line</b><p>{item.example}</p>
              {(lines.get(item.example) || 0)>1 && <small>This line matches {lines.get(item.example)} requirements. Check that it supports each one.</small>}
              <ShowInDraft line={item.example}/></>
            : <p>No close match found in your resume.</p>}
          {time?.dates.some(line=>line !== item.example) && <div className="relatedPair">
            <b>Related dates</b>
            {time.dates.filter(line=>line !== item.example).map(line=>
              <div className="roleDates" key={line}><p>{line}</p><ShowInDraft line={line}/></div>)}
          </div>}
          {extra && <div className="relatedPair">
            <b>Also on your resume · {pair.concepts.join(' · ')}</b>
            <blockquote>{extra}</blockquote>
            <ShowInDraft line={extra}/>
          </div>}
          {item.listed.length > 0 && <p className="unmet">Listed without a work example · {item.listed.join(', ')}</p>}
          {item.gaps.length > 0 && <p className="unmet">Check for {item.gaps.join(', ')}</p>}
        </div>
      </details>
    })}
  </section>
}

type Qualification = ScanReport['reqSkills'][number]
function Skills({report: {reqSkills, keywords}}: {report: ScanReport}) {
  const [selected, setSelected] = useState<Qualification | null>(null)
  const labels = {Demonstrated: 'Shown in use', Stated: 'Stated qualifications', Listed: 'Listed only', Missing: 'No clear evidence'}
  const groups = ['Demonstrated','Stated','Listed','Missing'] as const
  return <>
    <div className="columns">
      <section className="panel">
        <h2>Skills &amp; qualifications</h2>
        {!reqSkills.length && <p>No distinct skills detected in the posting.</p>}
        {reqSkills.some(skill=>skill.hit) && <p className="meta">Select a skill to see the line that matched.</p>}
        {groups.map(group => {
          const items = reqSkills.filter(item=>item.support === group)
          if (!items.length) return null
          return <div key={group}>
            <h3 className="sub">{labels[group]}</h3>
            <div className="chips">
              {items.map(item => !item.hit
                ? <span key={item.label} className="chip warn"><Icon name="search" size={14}/>{item.label}
                    {item.priority !== 'General' && <small> · {item.priority}</small>}</span>
                : <button key={item.label} type="button" className={'chip ' + (group==='Demonstrated'?'ok':'')}
                    aria-pressed={selected === item} aria-controls={'skillEvidence'+group}
                    onClick={() => setSelected(item === selected ? null : item)}>
                    <Icon name={group==='Demonstrated'?'check':'info'} size={14}/>{item.label}
                  </button>)}
            </div>
            <div id={'skillEvidence'+group} aria-live="polite">
              {selected?.support === group && <div id="skillEvidence" className="skillQuote">
                <b>{selected.label} · {selected.priority}</b><p>{selected.evidence}</p>
                {group === 'Listed' && <p>Describe a task you completed with this skill if you have one.</p>}
                <ShowInDraft line={selected.evidence}/>
              </div>}
            </div>
          </div>
        })}
      </section>
      <section className="panel">
        <h2>Other keywords</h2>
        {!keywords.length && <p>No additional keywords detected.</p>}
        {keywords.length > 0 && [true, false].map(hit => {
          const group = keywords.filter(item => item.hit === hit)
          return <div key={String(hit)}>
            <h3 className="sub">{hit ? 'Shared wording' : 'Other terms in the posting'}</h3>
            <div className="chips">
              {!group.length && <small>None in this scan.</small>}
              {group.map(({label})=><span key={label} className={'chip '+(hit?'ok':'warn')}>
                <Icon name={hit?'check':'search'} size={14}/>{label}</span>)}
            </div>
          </div>
        })}
      </section>
    </div>
    <p className="footnote">Only include skills you can support with real experience.</p>
  </>
}

function Formatting({report: {words, checks}}: {report: ScanReport}) {
  return <section className="panel">
    <h2>Readability checks</h2>
    <p>{words} words · {checks.filter(item => item.pass).length} of {checks.length} checks passed.
      These checks use extracted text and cannot evaluate page layout or font size.</p>
    {checks.map(item => <div className={'checkRow' + (item.pass ? ' good' : '')} key={item.label}>
      <Icon name={item.pass ? 'circle-check' : 'circle-alert'} size={21}/>
      <div><h3>{item.label}</h3><p>{item.pass ? 'Looks good.' : item.tip}</p></div>
    </div>)}
  </section>
}

function NextSteps({priorities}: Pick<Props, 'priorities'>) {
  return <section className="panel">
    <h2>Priorities for this application</h2>
    {priorities.map(([title, text]) => <div className="checkRow" key={title}>
      <Icon name="lightbulb" size={20}/><div><h3>{title}</h3><p>{text}</p></div>
    </div>)}
    <Action action="tool" value="improve" variant="soft" icon="sparkles">Open action plan</Action>
  </section>
}

const tabs = [['Evidence'], ['Skills & keywords', 'Skills'], ['Formatting', 'Format'], ['Next steps']] as const

export function MatchReport({data, tab}: {data: Props; tab: number}) {
  const check = useRelatedExamples(localInput(data.report.evidence, data.examples))
  return <div id="matchReport"><Locate.Provider value={data.onLocate}>
    <ScoreSummary report={data.report} originalScore={data.originalScore}/>
    <div className="tabs" role="group" aria-label="Report sections">
      {tabs.map(([label, short], index) => <button type="button" data-act="tab" data-value={index}
        key={label} aria-pressed={tab === index} className={tab === index ? 'active' : ''} aria-label={label}>
        {short ? <><span>{label}</span><span className="compact">{short}</span></> : label}
      </button>)}
    </div>
    <div id="tabContent">
      {tab === 0 && <Evidence report={data.report} check={check}/>}
      {tab === 1 && <Skills report={data.report}/>}
      {tab === 2 && <Formatting report={data.report}/>}
      {tab === 3 && <NextSteps priorities={data.priorities}/>}
    </div>
    <div className="row reportend">
      <Action action="print" variant="btn" icon="printer">Print report</Action>
      <Action action="tool" value="rewrite" variant="primary" icon="file-pen-line">Review &amp; edit resume</Action>
    </div>
  </Locate.Provider></div>
}
