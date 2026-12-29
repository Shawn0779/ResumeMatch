// The deferred views use the scanner’s existing matchers, including its
// compiled regular expressions. Keep the rules out of the second bundle.
type Claims = typeof import('./claims.mts')

type Line = {index:number; line:string}
export type Finding = Line & {
  title:string
  tip:string
  related?:Line
}
const weak = /^(?:I (?:was )?|we (?:were )?)?(?:responsible for|worked (?:with|on|as)|(?:was )?involved in|in charge of|helped(?: with)?|assisted with|participated in|tasked with|duties included)\b/i
const mark = /^(?:[-–—•●∙▪◦*]|\d+[.)])\s*/
const heading = /^(?:skills|education|certifications|tools|languages|technologies|expertise|core competencies)\s*:/i
const extraWorkSection = /^(?:(?:selected|personal|academic|key|recent|volunteer|relevant) )?(?:projects?|project experience|internships?|internship experience|volunteer work|work history)[: ]*$/i
const skipSection = /\b(?:skills|education|certifications|languages|interests|competencies|expertise)\b/i
const maxLines = 160

// Retain source line numbers, including blank lines. Work in the same units as
// the draft textarea. An identical sentence may appear under two employers.
function examples(text:string,{bullet,hasContact,sections,strong,supportedText}:Claims) {
  const rows:Line[] = []
  let skip = false
  for (const [index,raw] of text.split('\n').entries()) {
    const line = raw.trim()
    if (!line) continue
    if (sections.test(line) || extraWorkSection.test(line)) { skip = skipSection.test(line); continue }
    const t = bullet(line)
    if (skip || t.length<12 || heading.test(t) || hasContact(t) ||
        /\b(?:19|20)\d\d\s*[–—-]\s*(?:present|\d)/i.test(t)) continue
    if (!mark.test(line) && !strong.test(t) && !weak.test(t) && !/^(?:[a-z]+ed|taught|grew|cut|ran|sold|wrote)\s/i.test(t)) continue
    if (t.split(/\s+/).length<3 || !supportedText(t)) continue
    rows.push({line,index})
    if (rows.length>maxLines) break
  }
  return rows
}

// Look for a shared sequence of words as well as shared vocabulary. Similar
// examples deserve a review, never automatic deletion or a scoring penalty.
function signature(t:string) {
  const key = t.toLowerCase().replace(/\s+/g,' ').replace(/[.!]$/,'')
  const words = key.match(/[\p{L}\p{N}+#%]+/gu) ?? []
  const pairs = new Set(words.slice(1).map((word,i)=>words[i]+' '+word))
  return {key,words,pairs}
}
function similar(a:Set<string>,b:Set<string>) {
  if (Math.min(a.size,b.size)<5 || Math.min(a.size,b.size)<.64*Math.max(a.size,b.size)) return false
  let hits = 0
  for (const item of a) if (b.has(item)) hits++
  return hits>=5 && 2*hits >= .72*(a.size+b.size)
}

export function reviewBullets(text:string,claims:Claims) {
  const {bullet,strong} = claims
  const all = examples(text,claims)
  const rows = all.slice(0,maxLines)
  const findings:Finding[] = []
  const seen = new Map<string,Line>()
  const previous:{row:Line; pairs:Set<string>}[] = []
  const starts = new Map<string,Line[]>()
  for (const row of rows) {
    const t = bullet(row.line)
    const {key,words,pairs} = signature(t)
    const same = seen.get(key)
    if (same) {
      findings.push({...row,title:'Repeated bullet',related:same,
        tip:'Check whether both roles need this example. Keep the clearest version or distinguish the results.'})
      continue
    }
    seen.set(key,row)
    const near = previous.find(item=>similar(item.pairs,pairs))
    previous.push({row,pairs})
    if (near) {
      findings.push({...row,title:'Similar wording',related:near.row,
        tip:'These lines share several phrases. Explain the distinct task, audience or result for each.'})
    } else if (weak.test(t)) {
      findings.push({...row,title:'Vague opening',
        tip:'What part did you personally handle? Start with that action and explain how it helped.'})
    } else if (words.length>35) {
      findings.push({...row,title:'Long bullet',
        tip:'Lead with the main result. Move a separate accomplishment to its own line.'})
    } else if (strong.test(t) && words[0]) {
      const verb = words[0]
      const group = starts.get(verb) ?? []
      group.push(row)
      starts.set(verb,group)
    }
  }
  for (const [verb,group] of starts) {
    if (group.length>=3) findings.push({...group[2]!,title:'Repeated opening',related:group[0],
      tip:group.length+' bullets start with “'+verb+'”. Use a more precise verb where the actual work differed.'})
  }
  return {count:rows.length,limited:all.length>maxLines,findings:findings.sort((a,b)=>a.index-b.index)}
}

const bridges = [
  ['Coaching',/\b(?:mentored|trained|taught|coached|onboarded)\b/i,/\b(?:train(?:ing|s)?|teach\w*|coach\w*|mentor\w*|onboarding)\b/i],
  ['Customer support',/\b(?:resolved|de-escalated|assisted|helped|served)\b.{0,70}\b(?:customers?|patients?|clients?|guests?)\b/i,/\b(?:customer service|client care|patient care|guest relations|customer support|client support)\b/i],
  ['Coordination',/\b(?:scheduled|organized|coordinated|planned)\b/i,/\b(?:schedul\w*|coordinat\w*|logistics|project management|operations)\b/i],
  ['Analysis',/\b(?:measured|analyzed|analysed|tracked|audited|investigated)\b/i,/\b(?:metrics|trends|reporting|analytics|analysis|analy[sz]\w*|insights)\b/i],
  ['Communication',/\b(?:presented|explained|documented|demonstrated)\b/i,/\b(?:communications?|presentations?|stakeholders?|documentation)\b/i],
  ['Process improvement',/\b(?:streamlined|simplified|automated|standardized|reduced delays)\b/i,/\b(?:efficiency|process improvement|optimi[sz]\w*|workflows?|automation)\b/i],
  ['Problem solving',/\b(?:troubleshot|diagnosed|debugged|fixed|resolved|repaired)\b/i,/\b(?:troubleshoot\w*|problem.solving|diagnos\w*|root cause|technical support)\b/i],
  ['Accuracy',/\b(?:reconciled|verified|inspected|audited|validated)\b/i,/\b(?:quality (?:control|assurance)|accuracy|attention to detail|compliance)\b/i]
] as const

// A transfer suggestion must have support in both documents. The two excerpts
// are prompts for the applicant, not proof of a credential or industry tenure.
export function transferPairs(r:string,j:string,claims:Claims) {
  const {bullet,supportedText,hasContact,sections} = claims
  const rows = examples(r,claims).slice(0,maxLines).filter(row=>row.line.length<=360)
    .map(row=>({...row,positive:supportedText(bullet(row.line))}))
  const needs = j.split(/\r?\n|[•▪]|(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s && s.length<=480 && !hasContact(s) && !sections.test(s))
    .map(line=>({line,positive:supportedText(line)}))
  return bridges.flatMap(([label,action,need])=>{
    const role = needs.find(s=>need.test(s.positive))
    const row = role && rows.find(s=>action.test(s.positive))
    return row ? [{label,index:row.index,line:row.line,need:role.line}] : []
  })
}
