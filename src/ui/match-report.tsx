import {createContext, useContext, useState} from 'react'
import {Icon, ScoreCard, Action} from './shared.tsx'
import {RelatedExperience, localInput, useRelatedExamples, type LocalCheck} from './related-experience.tsx'
import type {Requirement, ScanReport, Skill} from '../engine.mts'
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

function Evidence({items, check}: {items: Requirement[]; check: LocalCheck}) {
  const [gapsOnly, setGapsOnly] = useState(false)
  const rows = items.map((item, index) => ({item, index}))
  const review = rows.filter(({item}) => item.status !== 'Strong')
  const shown = gapsOnly ? review : rows
  const pairs = new Map(check?.state.status === 'ready'
    ? check.state.matches.map(pair => [pair.requirement, pair]) : [])
  const visible = shown.filter(({index}) => pairs.has(index)).length
  return <section className="panel evidence">
    <div className="row evidenceHeader">
      <h2>Requirement breakdown</h2>
      {review.length > 0 && review.length < items.length
        ? <button type="button" className="link" aria-pressed={gapsOnly} onClick={() => setGapsOnly(!gapsOnly)}>
          <Icon name={gapsOnly ? 'check' : 'list-filter'}/>Needs review ({review.length})
        </button> : <span className="meta">{items.length} requirement{items.length === 1 ? '' : 's'}</span>}
    </div>
    <p>{items.length
      ? 'Compare each requirement with the closest line in your resume. Check that the details agree.'
      : 'No specific requirements found. Add a posting with responsibilities or qualifications.'}</p>
    {check && <RelatedExperience check={check} visible={visible}/>}
    {shown.map(({item, index}, i) => {
      const pair = pairs.get(index)
      const extra = pair && check?.input.examples[pair.example]
      return <details className="requirement" key={index} open={i < 2}>
        <summary>
          <span className={'tag ' + item.status}>{item.status}</span>
          <span>{item.need}{extra && <small className="extraMark">Related example</small>}</span>
          <Icon name="chevron-down"/>
        </summary>
        <div className="example">
          {item.example
            ? <><b>Closest resume line</b><p>{item.example}</p><ShowInDraft line={item.example}/></>
            : <p>No close match found in your resume.</p>}
          {extra && <div className="relatedPair">
            <b>Also on your resume · {pair.concepts.join(' · ')}</b>
            <blockquote>{extra}</blockquote>
            <ShowInDraft line={extra}/>
          </div>}
          {item.gaps.length > 0 && <p className="unmet">Check for {item.gaps.join(', ')}</p>}
        </div>
      </details>
    })}
  </section>
}

function SkillGroup({items, title, found, missing}: {
  items: Skill[]; title: string; found: string; missing: string
}) {
  const [selected, setSelected] = useState<Skill | null>(null)
  const interactive = items.some(item => item.hit && item.evidence)
  return <section className="panel">
    <h2>{title}</h2>
    {!items.length && <p>No distinct entries detected. Try adding more of the posting.</p>}
    {items.length > 0 && [true, false].map(hit => {
      const group = items.filter(item => item.hit === hit)
      return <div key={String(hit)}>
        <h3 className="sub">{hit ? found : missing}</h3>
        <div className="chips">
          {!group.length && <small>None in this scan.</small>}
          {group.map(item => hit && item.evidence
            ? <button key={item.label} type="button" className="chip ok" aria-pressed={selected === item}
                aria-controls="skillEvidence" onClick={() => setSelected(item === selected ? null : item)}>
                <Icon name="check" size={14}/>{item.label}
              </button>
            : <span key={item.label} className={'chip ' + (hit ? 'ok' : 'warn')}>
                <Icon name={hit ? 'check' : 'search'} size={14}/>{item.label}
              </span>)}
        </div>
        {hit && interactive && <div id="skillEvidence" aria-live="polite">
          {selected ? <div className="skillQuote"><b>{selected.label}</b><p>{selected.evidence}</p>
              {selected.evidence && <ShowInDraft line={selected.evidence}/>}</div>
            : <p className="meta">Select a skill to see the line that matched.</p>}
        </div>}
      </div>
    })}
  </section>
}

function Skills({report}: {report: ScanReport}) {
  return <>
    <div className="columns">
      <SkillGroup items={report.reqSkills} title="Skills & qualifications" found="Found on your resume" missing="No clear evidence"/>
      <SkillGroup items={report.keywords} title="Other keywords" found="Shared wording" missing="Other terms in the posting"/>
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
      <i id="indicator" aria-hidden="true"/>
    </div>
    <div id="tabContent">
      {tab === 0 && <Evidence items={data.report.evidence} check={check}/>}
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
