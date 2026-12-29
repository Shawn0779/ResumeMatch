import {resumeCharacterLimit, jobCharacterLimit} from './resume-text.mts'
import {byPriority, scoreMatch, scoreResume, type Priority} from './scoring.mts'
import {postingRows, roleSignals} from './qualifications.mts'
import {duration, experienceChecks, type DurationCheck} from './experience.mts'
import {
  bullet, embed, found, hasContact, hasMetric, lines, sections, sim,
  snippets, stem, strong, supportedText, terms, vec, workLines
} from './language.mts'
import {rewriteLine} from './writing.mts'

// Shared by the inline scanner, scan worker and React views.
export type Skill = {label: string; hit: boolean; evidence?: string}
type Qualification = Skill & {
  topic: boolean
  evidence: string
  priority: Priority
  support: 'Demonstrated' | 'Listed' | 'Stated' | 'Missing'
}
export type Requirement = {
  priority: Priority
  duration: DurationCheck | null
  listed: string[]
  need: string
  status: 'Strong' | 'Partial' | 'Gap'
  example: string
  score: number
  gaps: string[]
}
export type Suggestion = {
  kind: 'Add' | 'Remove' | 'Improve'
  title: string
  quote: string
  tip: string
  index: number
  replacement: string | null
}
type Match = ReturnType<typeof scoreMatch> & {
  metadata: ReturnType<typeof jobMeta>
  reqSkills: Qualification[]
  seniority: ReturnType<typeof roleSignals>
  keywords: Skill[]
  checks: ReturnType<typeof formatChecks>
  evidence: Requirement[]
  ranked: string[]
  words: number
}
export type ScanReport = Match & {ats: ReturnType<typeof atsReview>}

function formatChecks(res:string){
 const ls=lines(res),words=res.trim().split(/\s+/).length,bul=workLines(res)
 const n=bul.filter(hasMetric).length
 const checks:[string,boolean,string][]=[
 ['Contact details',/\b[\w+.-]+@[\w.-]+\.[a-z]{2,}/i.test(res)&&/(?:\d[\s\-().]*){9,}/.test(res),'Include a professional email address and phone number.'],
 ['Clear headings',ls.filter(s=>sections.test(s)).length>=2,'Label sections with familiar headings such as Experience, Skills and Education.'],
 ['Scannable experience',/^\s*(?:[•●∙▪◦*–-]|\d+[.)])\s+/m.test(res)||bul.length>=3,'Break up experience into short, separate accomplishment statements.'],
 ['Concise writing',!snippets(res).some(x=>x.split(/\s+/).length>45),'Trim sentences above 45 words. Give each accomplishment its own bullet.'],
 ['Length',words>=120&&words<=1000,words<120?'Consider adding more detail about your work and projects.':'Consider trimming older experience to emphasize the most relevant details.'],
 ['Measurable impact',n>0,'Include a verified number, such as team size, time saved or customer volume.'],
 ['Action verbs',bul.length>0&&bul.filter(s=>strong.test(s)&&!/^(worked|helped|responsible)/i.test(s)).length>=bul.length*.5,'Start experience bullets with a specific action you took.']
 ]
 return checks.map(([label,pass,tip])=>({label,pass,tip}))
}
function jobMeta(j:string){
 const rows=lines(j).slice(0,8)
 const first=(rows.find(s=>/^(job title|role|position)\s*:/i.test(s))||rows[0]||'').replace(/^(job title|role|position)\s*:\s*/i,'')
 const [a='',b]=first.split(/\s+(?:at|@|\||—|–|-)\s+/i)
 const company=(rows.find(s=>/^(?:company|employer|organization)\s*:/i.test(s))||'').replace(/^[^:]+:\s*/,'')||b||''
 return {title:a.length>68||/[.!?]$/.test(a)||/^(?:we |about |join |looking |job description|requirements|responsibilities)/i.test(a)?'':a.trim(),company:company.length>65?'':company.trim()}
}
function keywordList(job:string,res:string,required:ReturnType<typeof found>){
 const set=new Set(required.flatMap(x=>terms(x.match)).map(stem)),r=new Set(terms(res).map(stem)), count=vec(terms(job).map(stem)),used=new Set<string>()
 const skip=/^(?:senior$|junior$|principal$|optional$|mandatory$|preferred$|bonus$|months?$|company|job|resume|salary|benefit|opportunit|applic|equal|employer|race|gender|environment|description|people|office|candidate|qualified|location|remote|level|employment|workplace|commit|growth|success|appreciat|passion|divers|inclus|employment|innovati|competitive|insurance|benefits|hiring|salary|wages|ideal|passionat|seek|responsibil|please|include|excite|someone|join|organization|description|industry|proven|familiar|learn|apply|full|contact|excellent|range|great|similar|highly|depend|minimum|maximum|legally|authorized|essential|regular|strong|solid|fast|require|duties|hours|covered|offer|follow|compensation|understand|flexible|position|within|person|build|expect|seeking|various|develop|desired|company|employ|years|experienc|demonstrat|drive|related|relevan|directly|technolog|daily|hands|additional|candidate|based|equivalent|skills|data$|including|best|want|responsible|maintain)/
 return terms(job).filter(w=>{const k=stem(w);if(used.has(k)||skip.test(w)||set.has(k)||w.length<4||!/[a-z]/i.test(w))return false;used.add(k);return true}).sort((a,b)=>(count.get(stem(b))??0)-(count.get(stem(a))??0)).slice(0,15).map(w=>({label:w,hit:r.has(stem(w))}))
}
function context(j:string){
 return j.replace(/(?:equal (?:opportunity|employment)|benefits include|what we offer|compensation and benefits|salary range|we do not discriminate)[\s\S]*/i,'').trim()||j
}
// Text-only readiness rubric. Never infer an employer's screening threshold.
function atsReview(text:string,report:Match,hasJob:boolean){
 const rows=text.split('\n'),items:Suggestion[]=[],checks=report.checks
 const passed=(label:string)=>checks.some(x=>x.label===label&&x.pass)
 const add=(kind:Suggestion['kind'],title:string,tip:string,index=-1,replacement:string|null=null)=>{
  const line=rows[index]||''
  items.push({kind,title,tip,index,quote:line.trim().slice(0,280),replacement})
 }
 const first=(re:RegExp)=>rows.findIndex(x=>re.test(bullet(x)))
 const gaps=report.reqSkills.filter(x=>!x.hit&&x.priority!=='Preferred').sort(byPriority).map(x=>x.label)
 const listed=report.reqSkills.filter(x=>x.support==='Listed').sort(byPriority)[0]
 const evidence=report.evidence.filter(x=>x.status!=='Strong'&&x.need.length>15).sort(byPriority)[0]
 const missingWords=report.keywords.filter(x=>!x.hit&&/^[a-z]{4,}$/i.test(x.label)).slice(0,4).map(x=>x.label)
 const experience=first(/^(?:(?:work|relevant|professional) )?(?:experience|projects|employment|work history)[: ]*$/i)
 const email=/\b[\w+.-]+@[\w.-]+\.[a-z]{2,}/i.test(text)
 const phone=/(?:\d[ \t\-().]*){9,}/.test(text)
 const headings=passed('Clear headings')
 const unique=new Set<string>()
 const keyOf=(t:string)=>t.toLowerCase().replace(/\s+/g,' ').replace(/[.!]$/,'')
 const work=report.ranked.filter(x=>{
  const key=keyOf(x)
  if(unique.has(key)||(!strong.test(x)&&!/^(?:I |we |was |redesigned |used |cut |grew |assisted |in charge of |performed |contributed |simplified |updated |saved )/i.test(x)))return false
  unique.add(key)
  return true
 })
 const locate=(t:string|undefined)=>t?rows.findIndex(row=>row.includes(t)):-1
 const scannable=/^\s*(?:[•●∙▪◦*–-]|\d+[.)])\s+/m.test(text)||work.length>=3
 const measured=work.filter(hasMetric).length
 const indirect=/^(?:worked|helped|responsible|in charge|was|I|we)\b/i
 const actions=work.filter(x=>!indirect.test(x)).length
 if(gaps.length)add('Add','Show relevant skills',gaps.slice(0,6).join(', ')+'. If you have used any of these, describe the task and result in a work or project bullet.',experience)
 if(listed)add('Improve','Show how you used '+listed.label,'If you have used '+listed.label+', describe one specific task and what changed. Keep the example accurate.',locate(listed.evidence))
 if(missingWords.length&&!gaps.length)add('Improve','Check the job wording','The posting uses “'+missingWords.join('”, “')+'”. Use the same wording where it accurately describes your work. Avoid keyword lists.',locate(evidence?.example))
 if(!email||!phone)add('Add','Complete your contact details','Put '+(!email&&!phone?'your email and phone number':!email?'your email address':'your phone number')+' near your name so the recruiter can reach you.',0)
 if(!headings)add('Add','Label the main sections','Use separate lines for headings such as Experience, Projects, Education and Skills.')
 if(!work.length)add('Add','Show what you did','Under Experience or Projects, describe one task you completed, the tool you used and the outcome.',experience)
 else if(measured<Math.min(2,work.length)){
  const line=work.find(x=>!hasMetric(x))
  add('Add','Give a result or scale','How many people, how often, or how much time did this save? Include a number only if you can verify it.',locate(line))
 }
 const seen=new Set<string>()
 let duplicate=false,padding=false,wordy=false,weak=false
 for(const [i,row] of rows.entries()){
  const t=bullet(row),key=keyOf(t)
  if(!t||hasContact(t)||sections.test(t))continue
  if(!duplicate&&key.length>=22&&seen.has(key)){
   duplicate=true
   add('Remove','Repeated line','This line appears twice. Keep the stronger example or explain what was different in this role.',i,'')
  }
  seen.add(key)
  if(!padding&&/^references (?:are )?available (?:up)?on request[.!]?$/i.test(t)){
   padding=true
   add('Remove','References statement','Free up this line for a relevant achievement unless the employer asks for references.',i,'')
  }
  if(!wordy&&/\b(?:in order to|due to the fact that|on a (?:daily|weekly|monthly|yearly) basis)\b/i.test(t)){
   wordy=true
   const shorter=row.replace(/\bin order to\b/gi,'to').replace(/\bdue to the fact that\b/gi,'because').replace(/\bon a (daily|weekly|monthly|yearly) basis\b/gi,'$1')
   add('Remove','Extra wording','Shorten this phrase while keeping the original meaning.',i,row.length>280?null:shorter.replace(/^(\s*[-•*]?\s*)([a-z])/,(_,a,b)=>a+b.toUpperCase()))
  }
  if(!weak&&/^(?:I (?:was )?)?(?:responsible for|worked (?:with|on)|was involved in|in charge of)\b/i.test(t)){
   weak=true
   const revised=t.length>280?t:rewriteLine(t)
   add('Improve','Lead with your action','Start with the work you did. Keep your role and the outcome accurate.',i,revised!==t&&revised.length<300&&row.includes(t)&&!/^(responsible for|in charge of)/i.test(revised)?row.replace(t,()=>revised):null)
  }
 }
 if(work.length>0&&work.length<3&&passed('Length'))add('Add','Show another accomplishment','Describe another project or task you completed, with the result. Only include relevant examples.',experience)
 if(!scannable)add('Improve','Separate your accomplishments','Put each accomplishment on a new line with a simple bullet.',locate(work[0]))
 const concise=checks.find(x=>x.label==='Concise writing')
 if(concise&&!concise.pass)add('Improve','Split a long sentence',concise.tip,rows.findIndex(x=>x.trim().split(/\s+/).length>45))
 const length=checks.find(x=>x.label==='Length')
 if(length&&!length.pass)add(report.words>1000?'Remove':'Add',report.words>1000?'Trim older details':'Expand your experience',report.words+' words. '+length.tip,experience)
 if(evidence)add('Improve','Connect your experience to the job','The posting asks for “'+evidence.need+'” '+(evidence.example?'Clarify how this example meets the requirement.':'If applicable, show a related accomplishment.'),locate(evidence.example))
 if(!weak&&work.length&&actions<work.length)add('Improve','Use a specific action verb','Describe the part you performed, keeping credit with the right person.',locate(work.find(x=>indirect.test(x))))
 const structure=8*Number(email)+7*Number(phone)+12*Number(headings)+8*Number(scannable)
 const impact=5*Math.min(3,work.length)+Math.round(12*actions/Math.max(3,work.length))+Math.round(13*Math.min(1,measured/2))
 const clarity=7*Number(passed('Length'))+6*Number(passed('Concise writing'))+6*Number(!duplicate)+6*Number(!(padding||wordy))
 return {...scoreResume(structure,impact,clarity,hasJob?report.score:null),items,hasJob,work:{count:work.length,actions,measured}}
}

function scan(resume:string,job:string,today = new Date()):ScanReport{
 const res=resume.trim().slice(0,resumeCharacterLimit),j=context(job.trim().slice(0,jobCharacterLimit)),checks=formatChecks(res)
 const cache=new Map<string,ReturnType<typeof embed>>()
 function project(t:string){
  const previous=cache.get(t)
  if(previous)return previous
  const value=embed(t)
  cache.set(t,value)
  return value
 }
 const candidates=snippets(res).filter(x=>!hasContact(x)).slice(0,150).map(project)
 const metadata=jobMeta(j)
 const seniority = roleSignals(metadata.title, res)
 const assessDuration = experienceChecks(res, today)
 const req = postingRows(j,metadata.title,metadata.company).map(({need,priority}) => ({...project(need),priority}))
 const priorities = new Map<string, Priority>()
 for (const row of req) {
   for (const {label} of row.skills) {
     const previous = priorities.get(label)
     if (!previous || previous==='General' || row.priority==='Required') priorities.set(label,row.priority)
   }
 }
 const needed=found(j).slice(0,45)
 // Prefer a specific accomplishment to a list of tools. Retain the original
 // excerpt for the editor and preserve document order for equally useful lines.
 const bySkill = new Map<string, ReturnType<typeof embed>>()
 for (const candidate of candidates) {
  for (const {label} of candidate.skills) {
   const previous = bySkill.get(label)
   if (!previous || candidate.evidenceRank > previous.evidenceRank ||
       (!candidate.evidenceRank && !previous.evidenceRank && duration(candidate.s) && !duration(previous.s))) bySkill.set(label, candidate)
  }
 }
 const reqSkills = needed.map(({label,topic}):Qualification => {
   const line = bySkill.get(label)
   const credential = /(?:degree|^PMP$|^CPR$|^BLS$|^RN$|^CNA$|^CompTIA$|^ServSafe$|^CDL$|^English$|^Spanish$|^Mandarin$|^French$|^Bilingual$)/i.test(label)
   const support = !line ? 'Missing' : line.evidenceRank ? 'Demonstrated'
     : credential || duration(line.s) ? 'Stated' : 'Listed'
   return {label,hit:!!line,evidence:line?.s||'',topic,priority:priorities.get(label)??'General',support}
 })
 const keywords=keywordList(supportedText(metadata.company?j.replace(metadata.company,''):j),supportedText(res),needed)
 const evidence=req.map((t):Requirement=>{
   const labels = t.skills.map(skill=>skill.label)
   const time = assessDuration(t.s,labels)
   const gaps = labels.filter(label=>!bySkill.has(label))
   const listed = reqSkills.filter(skill=>labels.includes(skill.label)&&skill.support==='Listed').map(skill=>skill.label)
   const best=candidates.map(c=>{
     const common = labels.filter(label=>c.skills.some(skill=>skill.label===label))
     const ratio = labels.length ? common.length/labels.length : 0
     const overlap = sim(t.features,c.features)
     let score = labels.length ? Math.min(1,.57*overlap+.43*ratio) : overlap
     // Prefer a relevant action to a near-verbatim skills list.
     if (common.length && !c.evidenceRank && common.some(label=>bySkill.get(label)?.evidenceRank)) score *= .44
     return {score,s:c.s,rank:c.evidenceRank}
   }).sort((a,b)=>b.score-a.score||b.rank-a.rank)[0]
   let confidence = best?.score || 0
   let example = best && confidence>.095 ? best.s : ''
   if (listed.length) confidence = Math.min(confidence, listed.length === labels.length ? .25 : .45)
   if (time) {
     const coverage = Math.min(1,(time.months ?? 0)/time.minimum)
     if (time.source === 'Stated') {
       example = time.example
       confidence = coverage === 1 ? Math.max(.75,confidence) : .18 + .29*coverage
     } else if (time.months) {
       confidence = .2 + .27*coverage
       if (!example) example = time.example
     } else {
       // A specific, shorter duration should never score below an unquantified mention.
       confidence = Math.min(confidence,.18)
     }
   }
   return {need:t.s,priority:t.priority,duration:time,example,score:Math.round(confidence*100),gaps,listed,
     status:confidence>=.49&&!gaps.length?'Strong':confidence>=.16?'Partial':'Gap'}
 })
 const {metrics,score}=scoreMatch({reqSkills,keywords,evidence,checks})
 const ranked=workLines(res).map(s=>{const v=project(s);return {s,n:Math.max(0,...req.map(q=>sim(q.features,v.features)))+(hasMetric(s)?.07:0)}}).sort((a,b)=>b.n-a.n).map(x=>x.s)
 const report={metadata,seniority,reqSkills,keywords,evidence,checks,metrics,score,ranked,words:res.split(/\s+/).length}
 const ats=atsReview(resume.slice(0,resumeCharacterLimit),report,!!j)
 return {...report,score:j?score:ats.score,ats}
}

export * as claims from './claims.mts'
export {scan, jobMeta, formatChecks, lines, workLines, found, sections, rewriteLine}
export {answerFeedback, tailored, recommendations, titlecase} from './writing.mts'
