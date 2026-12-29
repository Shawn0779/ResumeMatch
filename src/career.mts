import type {ScanReport} from './engine.mts'
import type {Job} from './workspace-data.mts'
import {byPriority, scoreMatch} from './scoring.mts'
import {validText, jobCharacterLimit, resumeCharacterLimit} from './resume-text.mts'

export type Entry = {text:string; name?:string; sample?:boolean}
export type Mode = 'jobs' | 'resumes'
export type Inputs = Record<Mode, Entry[]> & {mode: Mode}
export type Result = {report:ScanReport; corrections:number[]}
export type LabCache = {inputs?: Inputs; results?: Result[]}
export const limit = 5

export function start(resume:Entry, job:Entry, mode:Mode = 'jobs'): Inputs {
  return {resumes:[resume,{text:''}], jobs:[job,{text:''}], mode}
}
export function pairs(data:Inputs) {
  return data[data.mode].map((_,index)=>({
    resume:data.resumes[data.mode==='jobs' ? 0 : index]!,
    job:data.jobs[data.mode==='resumes' ? 0 : index]!
  }))
}
export function validate(data:Inputs) {
  for (const kind of ['resumes','jobs'] as const) {
    const max = kind==='jobs' ? jobCharacterLimit : resumeCharacterLimit
    const seen = new Set<string>()
    for (const [i,entry] of data[kind].entries()) {
      if (kind!==data.mode && i>0) break
      const label = (kind==='jobs' ? 'Job' : 'Resume') + (kind===data.mode ? ' '+(i+1) : '')
      const key = entry.text.trim().replace(/\s+/g,' ')
      if (entry.text.length > max) return label+' exceeds '+max.toLocaleString('en-US')+' characters.'
      if (!validText(key)) return label+' needs at least four words and 25 characters.'
      if (seen.has(key)) return label+' duplicates an earlier entry. Use a different text.'
      seen.add(key)
    }
  }
  return ''
}

// Retain original evidence and score. A review changes skill coverage only.
export function rank(results:Result[]) {
  return results.map(({report,corrections},index)=>{
    const skills = report.reqSkills.map((skill,i)=>({...skill,i,hit:corrections.includes(i) ? !skill.hit : skill.hit}))
    const {score,metrics} = corrections.length ? scoreMatch({...report,reqSkills:skills}) : report
    const weight = metrics.reduce((sum,[,,w])=>sum+w,0)
    const breakdown = metrics.map(([label,value,w])=>({
      label, value, lost: (100-value)*w/weight
    })).sort((a,b)=>b.lost-a.lost)
    return {index,score,breakdown,skills:skills.sort(byPriority),report}
  }).sort((a,b)=>b.score-a.score || a.index-b.index)
}

// These prompts point to real lines for review. They never create a claim or
// contribute to a match score, even if two industries share a vocabulary.
const bridges = [
  ['Coaching',/\b(?:mentored|trained|taught|coached|onboarded)\b/i,/\b(?:training|teach|coach|mentor|onboarding)\w*\b/i],
  ['Customer support',/\b(?:resolved|de-escalated|assisted|helped)\b.{0,70}\b(?:customers?|patients?|clients?|guests?)\b/i,/\b(?:customer|client|patient|guest|service|support)\w*\b/i],
  ['Coordination',/\b(?:scheduled|organized|coordinated|planned)\b/i,/\b(?:schedul\w*|coordinat\w*|logistics|project management|operations)\b/i],
  ['Analysis',/\b(?:measured|analyzed|analysed|tracked|audited|investigated)\b/i,/\b(?:metrics|trends|reporting|analy\w*|insights)\b/i],
  ['Communication',/\b(?:presented|explained|documented|demonstrated)\b/i,/\b(?:communications?|present\w*|stakeholders?|documentation)\b/i]
] as const
export function transferable(r:string,j:string) {
  const lines = r.split(/\r?\n/).map(s=>s.trim()).filter(s=>s.length>=20 && s.length<=360)
  return bridges.flatMap(([label,action,need])=>{
    const line = need.test(j) && lines.find(s=>action.test(s))
    return line ? [{label,line}] : []
  })
}

export const templates = ['Application update','Interview thank-you','Offer questions']
export function followUp(job:Pick<Job,'title'|'company'>,name:string,kind:number) {
  const role = (job.title.trim() || '[role]') + (job.company.trim() ? ' at '+job.company.trim() : '')
  const content = [
    'I’m following up on my application for '+role+'. I’m still interested in the role. Could you share any updates on the hiring timeline?',
    'Thank you for taking the time to talk about the '+role+' position. I especially enjoyed discussing [topic]. I’d love to bring my experience with [example] to the team.',
    'Thank you for the offer for '+role+'. Before I respond, could you clarify [question]? I appreciate your help.'
  ][kind]
  return 'Hi [name],\n\n'+content+'\n\nBest,\n'+(name || '[your name]')
}

export type Offer = {base:string; bonus:string; signing:string; cost:string; days:string}
export function totals(offer:Offer) {
  const {base,bonus,signing,cost,days} = offer
  if (!base.trim() || ![base,bonus,signing,cost].every(v=>!v || /^\d{1,10}(\.\d{1,2})?$/.test(v))
    || (days && (!/^\d{1,3}$/.test(days) || Number(days)>366))) return null
  const recurring = Math.round(Number(base)*100)+Math.round(Number(bonus)*100)-12*Math.round(Number(cost)*100)
  return {ongoing:recurring/100, first:(recurring+Math.round(Number(signing)*100))/100}
}
