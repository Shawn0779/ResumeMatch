import type {ScanReport} from './engine.mts'
import {byPriority, resumeWeights, combinedScore} from './scoring.mts'
import {rank} from './career.mts'

type Metric = {label:string; value:number; lost:number; tip:string}
export type ScoreKind = 'match' | 'resume'

function tips(report:ScanReport,skills:ReturnType<typeof rank>[number]['skills']):Record<string,string> {
  const missing = skills.filter(s=>!s.hit).slice(0,4).map(s=>s.label)
  const gap = [...report.evidence].filter(s=>s.status!=='Strong').sort(byPriority)[0]
  const keywords = report.keywords.filter(k=>!k.hit).slice(0,5).map(k=>k.label)
  const format = report.checks.find(c=>!c.pass)
  const {count,actions,measured} = report.ats.work
  const contact = report.ats.items.find(s=>s.title==='Complete your contact details')
  const failed = (name:string)=>report.checks.some(c=>c.label===name && !c.pass)
  return {
    Skills:missing.length ? 'Check for '+missing.join(', ')+'. Include only skills you can support.' : '',
    'Relevant experience':gap ? 'Show a specific example for “'+gap.need+'”' : 'Use a concrete example of doing the requested work.',
    Keywords:keywords.length ? 'Use the posting’s terms where accurate, including '+keywords.join(', ')+'.' : '',
    Formatting:format?.tip || '',
    Structure:contact?.tip || (failed('Clear headings') ? 'Add standard headings such as Experience and Skills.' : 'Separate accomplishments into short bullets.'),
    Experience:[
      count<3 && 'The scan identified '+count+' of 3 work examples. Describe a distinct task or project.',
      actions<count && 'Lead with your action on '+(count-actions)+(count-actions===1 ? ' line.' : ' lines.'),
      measured<2 && 'Include a verifiable result or measure of scale in two examples.'
    ].filter(Boolean).join(' '),
    Clarity:report.ats.items.find(s=>['Repeated line','Extra wording','References statement','Split a long sentence','Trim older details','Expand your experience'].includes(s.title))?.tip || 'Review length, repeated lines and extra wording.'
  }
}

// Round the contributions together. The displayed losses must add up to
// exactly 100 minus the displayed score even when some metrics are absent.
function wholePoints(metrics:Metric[],score:number) {
  const missing = 100-score-metrics.reduce((sum,row)=>sum+Math.floor(row.lost),0)
  const fraction = (m:Metric)=>m.lost-Math.floor(m.lost)
  return metrics.sort((a,b)=>fraction(b)-fraction(a))
    .map((m,i)=>({...m,lost:Math.floor(m.lost)+Number(i<missing)}))
    .sort((a,b)=>b.lost-a.lost)
}

export function reviewScore(report:ScanReport,kind:ScoreKind,corrections:number[]) {
  const {ats} = report
  const resume = kind==='resume' || !ats.hasJob
  const reviewed = rank([{report,corrections}])[0]!
  const hints = tips(report,reviewed.skills)
  const matchWeight = resume ? (ats.hasJob ? resumeWeights.match : 0) : 1
  const writingWeight = ats.hasJob ? resumeWeights.readiness : 1
  const metrics:Metric[] = []
  if (matchWeight) {
    for (const {label,value,lost} of reviewed.breakdown) {
      metrics.push({label,value,lost:lost*matchWeight,tip:hints[label] || ''})
    }
  }
  if (resume) {
    for (const [label,earned,maximum] of ats.metrics) {
      metrics.push({label,value:Math.round(100*earned/maximum),lost:(maximum-earned)*writingWeight,tip:hints[label] || ''})
    }
  }
  const original = resume ? ats.score : report.score
  const score = !resume ? reviewed.score : !ats.hasJob ? ats.score :
    combinedScore(ats.readiness,reviewed.score)
  return {score,original,skills:reviewed.skills,metrics:wholePoints(metrics,score)}
}
