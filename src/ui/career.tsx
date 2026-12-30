import type {Job, Version} from '../workspace-data.mts'
import type {ScanReport} from '../engine.mts'
import type {tabSlider} from './tab-slider.mts'
import {reviewViews, type ScoreProps} from './score-review.tsx'
import {transferPairs} from '../bullet-review.mts'
import {scheduleView, type ScheduleProps, type ScheduleTools} from './schedule.tsx'
import {wordLabel} from '../resume-text.mts'
import {start, pairs, validate, rank, sharedGaps, limit, followUp, templates, totals,
  type Mode, type Entry, type Result, type Inputs, type LabCache, type Offer} from '../career.mts'

declare const CAREER_CSS:string
export type CareerProps = ToolsProps | ScoreProps | ScheduleProps
type ToolsProps = {
  mode:'lab'|'follow'|'offers'
  cache:LabCache
  versions:Version[]
  jobs:Job[]
  name:string
  selected?:string
  resume:string
  job:string
  sample:boolean
  demoResume:string
  demoJob:string
  replacing:boolean
  parse:(file:File)=>Promise<string>
  compare:(r:string,j:string,done:(report:ScanReport)=>void,fail:(message:string)=>void)=>void
  stop:()=>void
  open:(r:string,j:string,sample:boolean)=>void
  slider:typeof tabSlider
}

const exampleJob = 'Data Analyst at Lakeview\n\nRequired qualifications\n• Analyze sales data with SQL and Python.\n• Build dashboards in Tableau and Excel.\n• Present business insights to stakeholders.'
const exampleResume = 'Sam Rivera\n\nEXPERIENCE\nData Analyst | Lakeview | 2022 – Present\n• Built SQL reports and Python dashboards for 12 stores.\n• Presented weekly forecasts to retail managers.\n\nSKILLS\nSQL, Python, Excel, Tableau'
const fields: [keyof Offer,string][] = [['base','Annual base pay'],['bonus','Expected annual bonus'],['signing','Signing bonus'],['cost','Monthly benefit costs'],['days','Paid days off per year']]
const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0})
const choices = ['jobs','resumes'] as const

export function createTools(React:typeof import('react'), claims:typeof import('../claims.mts'), schedule:ScheduleTools) {
  const {useState,useRef,useEffect,useLayoutEffect} = React
  const Schedule = scheduleView(React,schedule)
  const {Modes,ScoreReview,SkillList} = reviewViews(React,claims)

  function Lab(props:ToolsProps) {
    const {cache,resume,job,sample,versions} = props
    const current = (mode:Mode)=>start({text:resume,sample},{text:job,sample},mode)
    const [data,setData] = useState(()=>cache.inputs ?? current('jobs'))
    const [results,setResults] = useState(cache.results)
    const [message,say] = useState('')
    const [busy,setBusy] = useState(false)
    const [reset,setReset] = useState<Inputs>()
    const [confirm,setConfirm] = useState<number>()
    const [reviewing,setReviewing] = useState(false)
    const header = useRef<HTMLHeadingElement>(null)
    const prompt = useRef<HTMLDivElement>(null)
    useLayoutEffect(()=>{
      if (reset) prompt.current?.focus()
    },[reset])
    const alive = useRef(true)
    const running = useRef(false)
    const {mode} = data
    const common = mode==='jobs' ? 'resumes' : 'jobs'
    const group = pairs(data)
    const visible = !!results && !reviewing
    const ranking = results && visible ? rank(results) : []
    const gapsAcross = sharedGaps(mode,ranking)
    useEffect(()=>{
      alive.current = true
      return ()=>{
        alive.current = false
        if (running.current) props.stop()
      }
    },[])
    useLayoutEffect(()=>{
      const h = header.current
      if (h) {
        h.closest('dialog')?.scrollTo?.(0,0)
        h.focus({preventScroll:true})
      }
    },[visible])
    function change(next:Inputs) {
      setData(cache.inputs = next)
      setResults(cache.results = undefined)
      say('')
      setReviewing(false)
      setReset(undefined)
      setConfirm(undefined)
    }
    function replace(next:Inputs) {
      if (choices.some(kind=>data[kind].some(entry=>entry.text.trim()))) setReset(next)
      else change(next)
    }
    function update(kind:Mode,i:number,entry:Entry) {
      change({...data,[kind]:data[kind].map((old,index)=>i===index ? entry : old)})
    }
    async function upload(i:number,file:File) {
      setBusy(true)
      say('Reading '+file.name+'…')
      try {
        const text = await props.parse(file)
        if (alive.current) update('resumes',i,{text,name:file.name})
      } catch (error) {
        say(error instanceof Error ? error.message : 'Could not read that file.')
      } finally { setBusy(false) }
    }
    function run() {
      const error = validate(data)
      if (error) { say(error); return }
      const rows:Result[] = []
      running.current = true
      setBusy(true)
      function next() {
        if (!alive.current || !running.current) return
        const pair = group[rows.length]
        if (!pair) {
          running.current = false
          setBusy(false)
          say('')
          setResults(cache.results = rows)
          cache.inputs = data
          setReviewing(false)
          return
        }
        say('Comparing '+(rows.length+1)+' of '+group.length+'…')
        props.compare(pair.resume.text,pair.job.text,report=>{
          rows.push({report,corrections:[]})
          next()
        },message=>{running.current=false;setBusy(false);say(message)})
      }
      next()
    }
    function input(kind:Mode,entry:Entry,i:number) {
      const cv = kind==='resumes'
      const label = (cv ? 'Resume' : 'Job description')+(kind===mode ? ' '+(i+1) : '')
      const options:Entry[] = []
      if (cv ? resume : job) options.push({name:'Current '+(cv ? 'resume' : 'posting'),text:cv ? resume : job,sample})
      for (const v of versions) {
        const text = cv ? v.r : v.j
        if (text.trim()) options.push({name:v.name,text,sample:v.sample})
        const draft = v.drafts?.rewrite?.text
        if (cv && draft && draft!==text) options.push({name:v.name+' · Draft',text:draft,sample:v.sample})
      }
      return <section key={kind+i} className="labEntry">
        <div className="row">
          <label htmlFor={kind+i}>{label}</label>
          {kind===mode && data[kind].length>2 && <button className="link red" aria-label={'Remove '+label}
            onClick={()=>change({...data,[kind]:data[kind].filter((_,n)=>n!==i)})}>Remove</button>}
        </div>
        {(cv || !!options.length) && <div className="tools">
          {cv && <label className="btn labUpload">Choose file<input type="file" aria-label={'Upload '+label}
            accept=".pdf,.docx,.txt" onChange={event=>{
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void upload(i,file)
            }}/></label>}
          {!!options.length && <select aria-label={'Use saved text for '+label} value="" onChange={event=>update(kind,i,options[Number(event.target.value)]!)}>
            <option value="" disabled>Use existing…</option>
            {options.map((o,n)=><option key={n} value={n}>{o.name}</option>)}
          </select>}
        </div>}
        <textarea className="input" id={kind+i} value={entry.text} rows={kind===mode ? 4 : 3}
          placeholder={cv ? 'Paste a resume or choose a PDF, DOCX or TXT file' : 'Paste the full job posting'}
          onChange={event=>update(kind,i,{text:event.target.value,sample:entry.sample})}/>
        <small>{entry.name && entry.name+' · '}{entry.sample && 'Sample · '}{wordLabel(entry.text)}</small>
      </section>
    }
    function review(index:number,changes:number[]) {
      setResults(cache.results = results!.map((item,n)=>index===n ? {...item,corrections:changes} : item))
    }
    return <>
      <h3 tabIndex={-1} ref={header}>{visible ? 'Ranked by match' : mode==='jobs' ? 'One resume, several jobs' : 'One job, several resumes'}</h3>
      {results && visible ? <>
        <div className="row">
          <p>Compare estimates. Open a pair in Match Studio to tailor it or track the job.</p>
          <button className="btn" onClick={()=>{setConfirm(undefined);setReviewing(true)}}>Edit comparison</button>
        </div>
        {gapsAcross.length>0 && <details className="labEntry labGaps">
          <summary>{mode==='jobs' ? 'Skill gaps across postings' : 'Skills to check in other versions'} · {gapsAcross.length}</summary>
          <p>{mode==='jobs' ? 'These skills are missing from at least two matches. Check required skills first.' :
            'The highest-ranked resume lacks these matches. Check the other versions for an example you can verify.'}</p>
          {gapsAcross.map(({label,required,entries})=><div className="row" key={label}>
            <b>{label}</b>
            <span>{mode==='jobs' ? 'Jobs ' : entries.length===1 ? 'Resume ' : 'Resumes '}{entries.join(', ')}
              {required>0 && (mode==='jobs' ? ' · Required in '+required : ' · Required')}</span>
          </div>)}
        </details>}
        {ranking.map(({index,score,breakdown,skills,report},position)=>{
          const {resume:r,job:j} = group[index]!
          const entry = data[mode][index]!
          const title = entry.name || (mode==='jobs' && report.metadata.title) || (mode==='jobs' ? 'Job ' : 'Resume ')+(index+1)
          const gaps = skills.filter(x=>!x.hit)
          const changes = results[index]!.corrections
          const cues = transferPairs(r.text,j.text,claims)
          const launch = ()=>props.open(r.text,j.text,!!(r.sample || j.sample))
          return <section key={index} className="labEntry">
            <div className="labTitle"><span className="iconbox">{position+1}</span>
              <div><h3>{title}</h3><small>{mode==='jobs' ? 'Job ' : 'Resume '}{index+1} · {wordLabel(entry.text)}
                {mode==='jobs' && report.metadata.company && ' · '+report.metadata.company}</small></div>
              <strong>{score}%</strong>
            </div>
            {!!changes.length && <p>Reviewed estimate · Original match {report.score}%</p>}
            <p>{skills.length ? gaps.length ? 'Check for '+gaps.slice(0,4).map(s=>s.label).join(', ')+(gaps.length>4 ? ' and '+(gaps.length-4)+' more.' : '.') : 'All detected skills are covered.' : 'No specific skills detected. Review the wording.'}</p>
            <details><summary>Why this score?</summary>
              <p>Approximate points lost out of 100. Categories without evidence to assess share their weight among the others.</p>
              {breakdown.map(item=><div className="labMetric" key={item.label}>
                <span>{item.label} · {item.value}%</span><meter min={0} max={100} value={item.value} aria-label={item.label}/>
                <b>{item.lost ? '−'+item.lost.toFixed(1) : '0'} pts</b>
              </div>)}
            </details>
            {!!skills.length && <details><summary>Review skill matches · {skills.length-gaps.length}/{skills.length}</summary>
              <p>Check only skills supported by the resume. Changes update this ranking’s skill score. Match Studio uses the original scan.</p>
              <SkillList skills={skills} changes={changes} update={next=>review(index,next)}/>
            </details>}
            {!!cues.length && <details><summary>Transferable experience</summary>
              <p>Consider how these examples fit the new role. These prompts don’t change your score.</p>
              {cues.map(cue=><p key={cue.label}><b>{cue.label}</b> · {cue.line}</p>)}
            </details>}
            <details><summary>Compare evidence side by side</summary>
              <p>Highlighted phrases are exact skill names. The scan also recognizes related wording.</p>
              <div className="labGrid">{[r,j].map((source,n)=><div key={n}>
                <b>{n ? 'Job description' : 'Resume'}</b>
                <Evidence text={source.text} terms={skills.map(s=>s.label)}/>
              </div>)}</div>
            </details>
            {confirm===index ? <div role="group" aria-label="Replace scan">
              <p>This replaces the current scan and any unsaved drafts. Saved versions stay available.</p>
              <div className="tools"><button className="btn" onClick={()=>setConfirm(undefined)}>Cancel</button>
                <button className="primary" onClick={launch}>Replace and open</button></div>
            </div> : <button className={position===0 ? 'primary' : 'btn'} onClick={()=>props.replacing ? setConfirm(index) : launch()}>Open in Match Studio</button>}
          </section>
        })}
      </> : <>
        <fieldset disabled={busy || !!reset}>
          <Modes label="Compare" options={[['jobs','Compare jobs'],['resumes','Compare resumes']]} mode={mode} slider={props.slider} choose={value=>{if (value!==mode) change({...data,mode:value})}}/>
          <div className="row">
            <p>Rank two to five {mode}. Switch modes to reuse the first pair.</p>
            <button className="link" onClick={()=>{
              const example = start({text:props.demoResume,sample:true,name:'Design resume'},{text:props.demoJob,sample:true},mode)
              example.jobs[1] = {text:exampleJob,sample:true}
              example.resumes[1] = {text:exampleResume,sample:true,name:'Analytics resume'}
              replace(example)
            }}>Try an example</button>
          </div>
          {input(common,data[common][0]!,0)}
          <div className="labGrid">{data[mode].map((entry,i)=>input(mode,entry,i))}</div>
          <div className="tools">
            {data[mode].length<limit && <button className="btn" onClick={()=>change({...data,[mode]:[...data[mode],{text:''}]})}>Add {mode==='jobs' ? 'job' : 'resume'}</button>}
            {(resume || job) && <button className="link" onClick={()=>replace(current(mode))}>Use current scan</button>}
          </div>
        </fieldset>
        {!reset && <div className="labFoot">
          <span role="status">{message}</span>
          {busy ? running.current && <button className="btn" onClick={()=>{running.current=false;props.stop();setBusy(false);say('Comparison stopped.')}}>Stop comparison</button>
            : <button className="primary" onClick={()=>results ? setReviewing(false) : run()}>{results ? 'Back to ranking' : 'Rank '+mode}</button>}
        </div>}
      </>}
      {reset ? <div role="group" aria-label="Replace comparison" tabIndex={-1} ref={prompt}>
        <p>Replace all Match Lab entries and reviews? Your scan stays as it is.</p>
        <div className="tools"><button className="btn" onClick={()=>setReset(undefined)}>Cancel</button>
          <button className="primary" onClick={()=>change(reset)}>Replace entries</button></div>
      </div> : <div className="row">
        <small>Private to this tab. Reloading clears the lab.</small>
        <button className="link red" disabled={busy} onClick={()=>replace(start({text:''},{text:''},mode))}>Clear lab</button>
      </div>}
    </>
  }

  function Evidence({text,terms}:{text:string;terms:string[]}) {
    const pattern = terms.map(t=>t.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('|')
    const parts = pattern ? text.split(new RegExp('(?<![\\p{L}\\d])('+pattern+')(?![\\p{L}\\d])','giu')) : [text]
    return <div className="labText" tabIndex={0}>{parts.map((part,i)=>i%2 ? <mark key={i}>{part}</mark> : part)}</div>
  }

  function Follow({jobs,name,selected}:ToolsProps) {
    const next = selected ? jobs.find(job=>job.id===selected && job.stage!=='Closed') : schedule.pipeline(jobs).follow[0]
    const active = jobs.filter(job=>job.stage!=='Closed')
    const first = next || (selected ? undefined : active[0])
    const [id,setId] = useState(first?.id ?? '')
    const [kind,setKind] = useState(first?.stage==='Interview' ? 1 : first?.stage==='Offer' ? 2 : 0)
    const [draft,setDraft] = useState<string>()
    const [pending,setPending] = useState<{id:string;kind:number}>()
    const [message,say] = useState('')
    const box = useRef<HTMLTextAreaElement>(null)
    const job = active.find(item=>item.id===id)
    const template = followUp(job ?? {title:'',company:''},name,kind)
    const text = draft ?? template
    function choose(id:string,kind:number) {
      if (text!==template && !pending) {setPending({id,kind});return}
      setPending(undefined)
      setDraft(undefined)
      setKind(kind)
      setId(id)
      say('')
    }
    return <>
      <p>Personalize the placeholders before copying. Nothing is sent or saved. Closing clears this draft.</p>
      <div className="labGrid">
        <label>Application<select disabled={!!pending} value={id} onChange={e=>choose(e.target.value,kind)}>
          <option value="">Unlisted role</option>
          {active.map(item=><option value={item.id} key={item.id}>{[item.title,item.company].filter(Boolean).join(' · ')}</option>)}
        </select></label>
        <label>Template<select disabled={!!pending} value={kind} onChange={e=>choose(id,Number(e.target.value))}>
          {templates.map((title,i)=><option value={i} key={title}>{title}</option>)}
        </select></label>
      </div>
      {job && <small>{job.stage}{job.next && ' · Follow up '+job.next}</small>}
      {pending && <div className="tools"><p>Replace your edits?</p>
        <button className="btn" onClick={()=>setPending(undefined)}>Keep editing</button>
        <button className="soft" onClick={()=>choose(pending.id,pending.kind)}>Replace draft</button></div>}
      <label>Message<textarea ref={box} className="input" rows={8} value={text} onChange={event=>{setDraft(event.target.value);say('')}}/></label>
      <div className="labFoot"><span role="status">{message}</span>
        <button className="primary" disabled={!text.trim()} onClick={async()=>{
          try {await navigator.clipboard.writeText(text);say('Message copied.')}
          catch {box.current?.select();say('Text selected. Use Copy on your device.')}
        }}>Copy message</button>
      </div>
    </>
  }
  function Offers({jobs}:ToolsProps) {
    const roles = jobs.filter(item=>item.stage==='Offer')
    const [offers,setOffers] = useState(()=>[0,1].map(i=>({
      name:roles[i]?.company || roles[i]?.title || '',base:'',bonus:'',signing:'',cost:'',days:''
    })))
    const [a,b] = offers.map(totals)
    const diff = a && b ? Math.round((a.first-b.first)*100)/100 : null
    return <>
      <p>Compare cash in USD before taxes. Only base pay is required. Blank amounts count as zero. Closing clears your entries.</p>
      <div className="labGrid">{offers.map((offer,i)=>{
        const total = totals(offer)
        const change = (key:keyof typeof offer,value:string)=>setOffers(offers.map((o,n)=>n===i ? {...o,[key]:value} : o))
        return <fieldset key={i} className="labEntry">
          <legend>Offer {i+1}</legend>
          <label>Company or role<input className="input" value={offer.name} maxLength={100} onChange={event=>change('name',event.target.value)}/></label>
          {fields.map(([key,label])=><label key={key}>{label}
            <input className="input" inputMode={key==='days' ? 'numeric' : 'decimal'} value={offer[key]} placeholder={key==='base' ? 'Annual pay' : 'Optional'}
              onChange={e=>change(key,e.target.value.replace(/,/g,''))}/>
          </label>)}
          {offer.base && !total && <small>Enter nonnegative amounts with up to two decimal places and 0–366 whole days.</small>}
        </fieldset>
      })}</div>
      {a && b && <section aria-live="polite" className="labEntry">
        <h3>{diff ? (offers[diff>0 ? 0 : 1]!.name || (diff>0 ? 'Offer 1' : 'Offer 2'))+' pays '+money.format(Math.abs(diff))+' more in year one' : 'First-year cash is equal'}</h3>
        <div className="labGrid">{[a,b].map((sum,i)=><div key={i}>
          <b>{offers[i]!.name || 'Offer '+(i+1)}</b>
          <p>First year · {money.format(sum.first)}<br/>Ongoing · {money.format(sum.ongoing)}<br/>Days off · {offers[i]!.days || 'Unspecified'}</p>
        </div>)}</div>
      </section>}
      <small>Annual pay plus expected bonus, less 12 months of benefit costs. Only year one includes the signing bonus. Time off and equity have no cash value in this calculation.</small>
    </>
  }
  return function Career(props:CareerProps) {
    return <div className="career">
      <style>{CAREER_CSS}</style>
      {props.mode==='schedule' ? <Schedule {...props}/> : props.mode==='score' ? <ScoreReview {...props}/> : props.mode==='lab' ? <Lab {...props}/> : props.mode==='follow' ? <Follow {...props}/> : <Offers {...props}/>}
    </div>
  }
}
