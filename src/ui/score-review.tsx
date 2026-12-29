import type {ScanReport} from '../engine.mts'
import {reviewBullets, transferPairs} from '../bullet-review.mts'
import {reviewScore, type ScoreKind} from '../score-review.mts'
import type {tabSlider} from './tab-slider.mts'

export type ScoreProps = {
  mode:'score'
  kind:ScoreKind
  resume:string
  job:string
  report:ScanReport
  slider:typeof tabSlider
  locate?:(index:number)=>void
}
type ModeProps<T extends string> = {
  label:string
  options:[T,string][]
  mode:T
  slider:typeof tabSlider
  choose:(mode:T)=>void
}
type SkillProps = {
  skills:ReturnType<typeof reviewScore>['skills']
  changes:number[]
  update:(next:number[])=>void
}
type Panel = 'points'|'bullets'|'skills'

export function reviewViews(React:typeof import('react'), claims:typeof import('../claims.mts')) {
  const {useRef,useState,useLayoutEffect,useMemo} = React
  // Reviews expire with their scan. Changing a draft creates a new report,
  // so indices can never refer to skills in a different posting or profile.
  const reviews = new WeakMap<ScanReport,number[]>()

  function Modes<T extends string>({label,options,mode,slider,choose}:ModeProps<T>) {
    const track = useRef<HTMLDivElement>(null)
    const controller = useRef<ReturnType<typeof tabSlider>>(undefined)
    useLayoutEffect(()=>{
      const instance = controller.current = slider(track.current!)
      return ()=>instance.dispose()
    },[slider])
    useLayoutEffect(()=>controller.current?.sync(),[mode])
    return <div className="studioTools panel labModes" role="group" aria-label={label} ref={track}>
      {options.map(([kind,text])=><button key={kind} type="button" aria-pressed={kind===mode} onClick={()=>choose(kind)}>
        {text}
      </button>)}
    </div>
  }

  function SkillList({skills,changes,update}:SkillProps) {
    return <>
      {skills.map(skill=><label key={skill.i} className="labSkill">
        <input type="checkbox" checked={skill.hit} onChange={()=>update(changes.includes(skill.i)
          ? changes.filter(i=>i!==skill.i) : [...changes,skill.i])}/>
        <span>{skill.label} · {skill.priority}{changes.includes(skill.i) && ' · Adjusted'}
          <small>{skill.evidence || 'No matching line detected.'}</small>
        </span>
      </label>)}
      {!!changes.length && <button className="btn" onClick={()=>update([])}>Reset skill review</button>}
    </>
  }

  function ScoreReview({kind,report,resume,job,slider,locate}:ScoreProps) {
    const [panel,setPanel] = useState<Panel>('points')
    const [changes,setChanges] = useState(()=>reviews.get(report) || [])
    const {score,original,metrics,skills} = reviewScore(report,kind,changes)
    const bullets = useMemo(()=>reviewBullets(resume,claims),[resume])
    const pairs = useMemo(()=>transferPairs(resume,job,claims),[resume,job])
    const options:[Panel,string][] = [['points','Points'],['bullets','Bullets']]
    if (report.ats.hasJob && skills.length) options.push(['skills','Skills'])
    const title = kind==='match' ? 'Job match' : 'Estimated ATS score'
    const jump = (index:number)=>locate && <button className="btn" type="button"
      onClick={()=>locate(index)}>Show line {index+1} in draft</button>
    const losses = metrics.filter(m=>m.lost>0)
    return <>
      <div className="scoreHeadline" role="status" aria-atomic="true">
        <strong>{score}<small>/100</small></strong>
        <div><h3>{title}</h3>
          <p>{changes.length ? 'Reviewed estimate · Original '+original+'/100' :
            report.ats.hasJob ? [report.metadata.title,report.metadata.company].filter(Boolean).join(' · ') || 'With job posting' : 'Resume only'}</p>
        </div>
      </div>
      <Modes label="Score review sections" mode={panel} options={options} slider={slider} choose={setPanel}/>
      {panel==='points' ? <>
        <section className="labEntry scoreRows">
          <h3>{losses.length ? 'Where you lost '+(100-score)+(score===99 ? ' point' : ' points') : 'Full points on these checks'}</h3>
          {losses.length>0 && <p>Start with the largest gap. Points are rounded together to match the score above.</p>}
          {metrics.map(m=><div key={m.label} className="pointRow">
            <div><b>{m.label}</b><span>{m.value}%</span>
              <strong>{m.lost ? '−'+m.lost+(m.lost===1 ? ' pt' : ' pts') : '0 pts'}</strong>
            </div>
            <div className="pointBar" aria-hidden="true"><i style={{width:m.value+'%'}}/></div>
            {!!m.lost && <p>{m.tip}</p>}
          </div>)}
        </section>
        <details><summary>How scoring works</summary>
          {kind==='resume' && <p>Resume checks cover structure (35 points), experience (40) and clarity (25). With a posting, job match counts for 70% and resume checks for 30%.</p>}
          {report.ats.hasJob && <p>Job match weighs skills at 45%, relevant experience at 30%, keywords at 15% and formatting at 10%. Unused categories share their weight among the others. Required items count three times as much as preferred ones.</p>}
          <p>Percentages show performance within a category. Point gaps reflect its weight. This is an editing estimate based on English text. Employers set their own criteria.</p>
        </details>
      </> : panel==='bullets' ? <>
        <div>
          <h3>{bullets.count ? bullets.count+(bullets.count===1 ? ' work example' : ' work examples')+' checked' : 'No work examples detected'}</h3>
          <p>{!bullets.count ? 'Put each accomplishment on a separate line under Experience or Projects.' :
            bullets.findings.length ? 'Review these lines before editing. These tips add no extra score penalties.' :
            'No repeated or vague wording flagged. Check that each line describes your role and the result.'}</p>
          {bullets.limited && <small>Showing the first {bullets.count} examples.</small>}
        </div>
        {bullets.findings.map(item=><section key={item.index} className="labEntry">
          <h3>{item.title}</h3>
          <div className={item.related ? 'labGrid' : ''}>
            {item.related && <div className="reviewQuote"><small>Line {item.related.index+1}</small>{item.related.line}</div>}
            <div className="reviewQuote"><small>Line {item.index+1}</small>{item.line}</div>
          </div>
          <p>{item.tip}</p>
          <div className="tools">{item.related && jump(item.related.index)}{jump(item.index)}</div>
        </section>)}
        {!!pairs.length && <>
          <div><h3>Transferable experience</h3><p>Consider how these examples relate to the posting. Only claim experience you can support.</p></div>
          {pairs.map(pair=><section key={pair.label} className="labEntry">
            <h3>{pair.label}</h3>
            <div className="labGrid">
              <div className="reviewQuote"><small>Your resume · Line {pair.index+1}</small>{pair.line}</div>
              <div className="reviewQuote"><small>Job posting</small>{pair.need}</div>
            </div>
            {jump(pair.index)}
          </section>)}
        </>}
      </> : <section className="labEntry">
        <h3>{skills.filter(s=>s.hit).length} of {skills.length} skills covered</h3>
        <p>Check only skills your resume supports. Changes update the estimate in Score review for this scan. The original score, evidence and saved versions stay unchanged.</p>
        <SkillList skills={skills} changes={changes} update={next=>{
          reviews.set(report,next)
          setChanges(next)
        }}/>
      </section>}
    </>
  }
  return {Modes,SkillList,ScoreReview}
}
