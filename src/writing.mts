import {bullet, embed, hasContact, hasMetric, sim, strong} from './language.mts'
import {byPriority} from './scoring.mts'
import type {ScanReport} from './engine.mts'

export type ApplicationDetails = {title: string; company: string; name: string; detail: string}
export type Recommendation = [title: string, tip: string]

function titlecase(s:string){return s.replace(/[a-zA-Z]/,x=>x.toUpperCase())}
const tidy=(s:string)=>s.replace(/[;:.\s]+$/,'').trim()
const results:Record<string,string>={increasing:'Increased',reducing:'Reduced',improving:'Improved',cutting:'Cut',saving:'Saved',raising:'Raised',decreasing:'Decreased',boosting:'Boosted',growing:'Grew',lowering:'Lowered',generating:'Generated',lifting:'Lifted',shortening:'Shortened'}
const actions:Record<string,string>={built:'building',created:'creating',led:'leading',tested:'testing',wrote:'writing',ran:'running',designed:'designing',shipped:'shipping',developed:'developing',automated:'automating',managed:'managing',launched:'launching',analyzed:'analyzing',trained:'training',updated:'updating',implemented:'implementing',worked:'working',redesigned:'redesigning',simplified:'simplifying',delivered:'delivering',optimized:'optimizing',deployed:'deploying',collaborated:'collaborating',supported:'supporting',partnered:'partnering',introduced:'introducing',coached:'coaching',resolved:'resolving'}

function rewriteLine(x:string){
 const original=bullet(x)
 if(!original||hasContact(original)||original.includes('|'))return original
 let b=original.replace(/\s+/g,' ')
 // Drop the subject only for action bullets. “I have 5 years…” needs its verb.
 const action=b.replace(/^I (?:have )?/i,'')
 const duty=/^(?:was )?(?:responsible for|in charge of) (?:the )?(?=[a-z]+ing\b)/i
 if(strong.test(action)||duty.test(action)||/^was involved in /i.test(action))b=action
 const hasDuty=duty.test(b)
 const pairs:[RegExp,string][]=[
 [duty,''],
 [/^helped (customers|users|clients|colleagues|teammates|shoppers|employees)\b/i,'Helped $1'],
 [/^helped (?:to )?(build|develop|create|test|reduce|grow|design|launch|optimize|review|manage|improve|prepare|support|complete|coordinate|organize|deliver|implement)\b/i,'Helped $1'],
 [/^worked with (.+?) to /i,'Partnered with $1 to '],
 [/^worked on /i,'Contributed to '],[/^was involved in /i,'Contributed to '],
 [/^assisted with /i,'Supported '],[/^provided (?:assistance|support) to /i,'Supported '],
 [/^helping /i,'Helped '],[/^managing /i,'Managed '],[/^supporting /i,'Supported '],[/^leading /i,'Led '],
 [/^creating /i,'Created '],[/^developing /i,'Developed '],[/^coordinating /i,'Coordinated '],[/^analyzing /i,'Analyzed '],[/^designing /i,'Designed '],[/^working /i,'Worked '],[/^performing /i,'Performed '],[/^building /i,'Built '],[/^driving /i,'Drove '],[/^ensuring /i,'Ensured '],[/^providing /i,'Provided '],[/^handling /i,'Handled '],[/^assisting /i,'Assisted '],[/^organizing /i,'Organized '],[/^maintaining /i,'Maintained '],[/^testing /i,'Tested '],
 [/\bin order to\b/gi,'to'],[/\bon a daily basis\b/gi,'daily'],[/\bon a weekly basis\b/gi,'weekly'],[/\butilized\b/gi,'used'],[/\ba total of /gi,''],[/\bsuccessfully /gi,''],[/\bvarious /gi,''],[/\bmultiple different /gi,'multiple ']
 ]
 for(const [k,v]of pairs)b=b.replace(k,v)
 if(hasDuty&&!strong.test(b)&&!/^\w+ed\b/i.test(b))b=original
 const match=tidy(b).match(/^(.+?),\s+(increasing|reducing|improving|cutting|saving|raising|decreasing|boosting|growing|lowering|generating|lifting|shortening) (.{6,80})$/i)
 if(match){
  const [,work,change,metric]=match
  if(work&&change&&metric&&hasMetric(metric)&&!/\b(?:and|then)\s+\w+ed\b/i.test(work)){
   const verb=results[change.toLowerCase()]
   const draft=work.replace(/^[a-z]+/i,v=>actions[v.toLowerCase()]||v)
   if(verb&&draft!==work)b=verb+' '+metric+(/\bby\b/i.test(metric)?' after ':' by ')+draft
  }
 }
 return titlecase(tidy(b)).replace(/([^!?])$/,'$1.')
}
function tailored(report:ScanReport,resume:string,_job:string,details:Partial<ApplicationDetails>){
 const {title,company,name,detail}=details,org=company||'your team',to=company?'Dear '+company+' hiring team,':'Dear Hiring Team,'
 const role=(noun:string)=>title?'the '+title+(/\b(?:position|role)$/i.test(title)?'':' '+noun):'this '+noun
 const skillName=(q:ScanReport['reqSkills'][number])=>q.topic?q.label.replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase()):q.label
 const supported=report.reqSkills.filter(q=>q.hit).sort(byPriority)
 const match=supported.map(skillName),gaps=report.reqSkills.filter(q=>!q.hit).sort(byPriority).map(skillName)
 const topic=match.slice(0,2).join(' and ')||'the work described in your posting'
 const evidence:string[]=[],examples=new Set<string>(),rewrites=new Map<string,string>()
 // Ranked text can include degree names and headings. Only turn recognizable
 // actions into personal statements and preserve the subject of team results.
 for(const raw of report.ranked){
  const line=bullet(raw)
  if(!line||hasContact(line)||line.includes('|')||/^(?:lead|design) (?:\w+ ){0,3}(?:designer|engineer|manager|specialist|analyst|director|developer|consultant)\b/i.test(line))continue
  const text=rewriteLine(line)
  let sentence:string
  if(/^(?:I|we|my team|our team)\b/i.test(text))sentence=text
  else if(/^(?:responsible for|in charge of|tasked with)\b/i.test(text))sentence='I was '+text.charAt(0).toLowerCase()+text.slice(1)
  else if(strong.test(text)||/^(?:was|used|redesigned|simplified|updated|performed|grew|saved|cut|lowered|boosted|shortened|decreased)\b/i.test(text))sentence='I '+text.charAt(0).toLowerCase()+text.slice(1)
  else continue
  rewrites.set(line,text)
  if(examples.size<4&&!examples.has(sentence)){
   examples.add(sentence)
   evidence.push(line)
  }
 }
 const example=[...examples]
 const full=resume.split('\n').map(row=>{
  const item=bullet(row)
  const rewrite=rewrites.get(item)
  return rewrite===undefined?row:row.replace(item,()=>rewrite)
 }).join('\n')
 const intro=title?'I’m applying for '+role('position')+(company?' at '+company:'')+'.':'I’m interested in the opportunity to join '+org+'.'
 const reason=detail?.trim().replace(/([^.!?])$/,'$1.')||(match.length?'Your focus on '+topic+' stood out to me.':'')
 return {
 rewrite:full,
 letter:[to,[intro,reason].filter(Boolean).join(' '),
 example.slice(0,2).join(' '),
 example.length>2?example[2]+' I would bring that experience to '+org+'.':'',
 'I’d welcome a conversation about what success in this role would look like during the first few months. Thank you for considering my application.',
 'Best regards,'+(name?'\n'+name:'')].filter(Boolean).join('\n\n'),
 interview:[
 ['Walk me through your background. What drew you to '+role('role')+'?',detail?'Start with your motivation, then connect it to one specific project.':'Give a short overview and connect one project to '+topic+'.'],
 ['Tell me about a time you used '+(match[0]||'your strongest skill')+' to solve a problem.',evidence[0]?'Use this example and explain your individual contribution. “'+(supported[0]?.evidence||evidence[0])+'”':'Describe the problem, your approach and what changed.'],
 ['How do you know your work made a difference?',(evidence.find(hasMetric)?'Explain how you measured this result. “'+evidence.find(hasMetric)+'”':'Describe a change you observed. Include a verified result if available.')],
 [gaps.length?'How would you approach a task that requires '+gaps[0]+'?':'What is a skill you are still developing?', 'Be candid about your current experience. Give a related example and outline a practical learning plan.'],
 ['Describe a disagreement you had with a teammate. How did you handle it?', 'Explain each viewpoint and what you did to reach a decision. End with the outcome.'],
 ['What would you like to ask us?', 'Try asking how '+org+' measures success in the first 90 days or which project needs attention first.']
 ].map(([q,a],i)=>(i+1)+'. '+q+'\n'+a).join('\n\n'),
 improve:recommendations(report).map(([t,s])=>t+'\n'+s).join('\n\n')
 }
}
function recommendations(report:ScanReport){
 const missing=report.reqSkills.filter(k=>!k.hit && k.priority!=='Preferred').sort(byPriority)
 const listed=report.reqSkills.filter(k=>k.support==='Listed').sort(byPriority)[0]
 const review=report.evidence.filter(item=>item.status!=='Strong').sort((a,b)=>byPriority(a,b)||a.score-b.score)
 const weak=review[0],top=report.ranked[0],out:Recommendation[]=[]
 const time=review.find(item=>item.duration)
 if(time?.duration)out.push(['Check the experience requested','“'+time.need+'” '+time.duration.summary+' Include only dates and responsibilities you can verify.'])
 if(missing.length)out.push(['Show evidence for '+missing.slice(0,2).map(k=>k.label).join(' and '),'If you have used these skills, add a bullet naming the task, tool and result. Leave out anything you cannot back up in an interview.'])
 if(listed)out.push(['Show how you used '+listed.label,'Your resume mentions “'+listed.evidence+'” If you have an example, describe the task and its outcome.'])
 const preferred=report.reqSkills.filter(k=>!k.hit && k.priority==='Preferred')
 if(preferred.length)out.push(['Optional skills',preferred.map(k=>k.label).join(', ')+'. Include these only if relevant and accurate.'])
 if(top)out.push(['Lead with relevant work','Move this example closer to the top of its role. “'+top+'”'])
 if(weak&&!weak.duration&&!weak.listed.length)out.push(['Address a weak match','The posting asks for “'+weak.need+'” '+(weak.example?'Consider adding specific context to “'+weak.example+'”':'If applicable, connect this to a project, class or past position.')])
 const improve=report.ranked.find(t=>!hasMetric(t))
 if(improve)out.push(['Give the reader a sense of scale','For “'+improve+'” add a verified measure such as volume, frequency or time saved.'])
 out.push(...report.checks.filter(c=>!c.pass).map((c):Recommendation=>[c.label,c.tip]))
 if(!out.length)out.push(['Check your strongest statements','Confirm dates and outcomes, then ask someone familiar with your work to review the final wording.'])
 return out
}
// Compare a practice answer to one role requirement, using the same local
// language features as the report. These are writing cues, never a hiring score.
function answerFeedback(need:string,text:string):[pass:boolean,label:string,tip:string][]{
 const target=embed(need),answer=embed(text)
 const overlap=sim(target.features,answer.features)
 const skills=target.skills.filter(k=>answer.skills.some(a=>a.label===k.label)).map(k=>k.label)
 const related=skills.length>0||overlap>.19
 const action=/\bI (?:personally |also |then )?(?:\w+ed|led|ran|built|drove|wrote|chose|taught|sold|made|took|set up|spoke|grew|cut|found|gave|brought|put|met|won|went|sent|dealt|fixed|did|kept)\b/i.test(text)
 const outcome=/\b(?:as a result|which (?:led|meant|helped)|resulted in|cut|rose|fell|improved|increased|decreased|reduced|saved|grew|faster|fewer|learned|resolved|achieved|prevented|enabled|dropped|eliminated)\b/i.test(text)
 const skill=target.skills[0]?.label
 return [
  [related,'Connection to the role',skills.length?'Your answer mentions '+skills.slice(0,3).join(' and ')+'.':related?'Your wording relates to this requirement. Explain why the example matters.':skill?'Connect your example to '+skill+' or explain how a related skill transfers.':'Tie one step in your example directly to the requirement.'],
  [action,'Your contribution',action?'You describe a step you took. Be ready to explain that choice.':'Describe a specific action you took, keeping credit for team results with the team.'],
  [outcome,'Outcome',outcome?(hasMetric(text)?'You describe a result and include a number. Be ready to explain how you measured it.':'You describe a change. Give a concrete example of how you noticed it.'):'What changed afterward? Describe a result, feedback you received or a lesson you applied.']
 ]
}

export {titlecase, rewriteLine, tailored, recommendations, answerFeedback}
