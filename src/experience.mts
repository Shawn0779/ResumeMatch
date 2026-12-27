import {found, hasContact, lines, sections, stem, supportedText, terms} from './language.mts'

type Source = 'Stated' | 'Dated roles' | 'Unknown'
export type DurationCheck = {
  minimum: number
  months: number | null
  source: Source
  example: string
  dates: string[]
  summary: string
}
const words = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const number = '(?:\\d{1,3}(?:\\.\\d+)?|'+words.join('|')+')'
const quantity = new RegExp('(?<![\\w.])('+number+')\\s*\\+?(?:\\s*(?:[-–—]|to)\\s*'+number+')?\\s*\\+?\\s*(years?|yrs?|months?|mos?)\\b','i')

// Use only the lower endpoint of a range. Ignore dates, age, program lengths,
// lookback windows and numbers that describe benefits instead of experience.
export function duration(text:string) {
  const supported = supportedText(text)
  const match = supported.match(quantity)
  if (!match?.[1] || !match[2] || match.index === undefined) return null
  const before = supported.slice(0,match.index), after = supported.slice(match.index + match[0].length)
  if (/\b(?:past|last|within|up to|under|(?<!no )less than|(?<!no )fewer than|younger than|age|maximum(?: of)?)\s*$/i.test(before)
      || /^\s*(?:old\b|ago\b|of age|degree|program|course|contract|warranty|of (?:college|school|study|education|benefits|training)|(?:of )?(?:paid )?(?:vacation|leave|pto))/i.test(after)) return null
  const n = /^\d/.test(match[1]) ? Number(match[1]) : words.indexOf(match[1].toLowerCase())
  const months = Math.round(n * (/^y/i.test(match[2]) ? 12 : 1))
  return months > 0 && months <= 960 ? months : null
}

function durationClauses(line:string) {
  return line.split(/[;!?]|\.(?=\s)/).flatMap(sentence => {
    // A shared "three years with SQL and Excel" is one claim. With multiple
    // quantities, keep the time next to its own subject on either side.
    const count = sentence.match(new RegExp(quantity,'gi'))?.length ?? 0
    return count > 1 ? sentence.split(/,|\b(?:but|and)\b/i) : [sentence]
  })
}

const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const startDate = '(?:\\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|0?[1-9]|1[0-2])\\.?[ /-]+)?\\b((?:19|20)\\d\\d)\\b'
const period = new RegExp(startDate+'\\s*(?:[-–—]|to|through)\\s*(?:(present|current|now)\\b|'+startDate+')','i')
const monthOf = (m:string|undefined) => !m ? 0 : Number(m) ? Number(m)-1 : monthNames.indexOf(m.slice(0,3).toLowerCase())

type Interval = {start: number; end: number; line: string; context: string[]}
type Claim = {text: string; months: number; line: string}
const ignore = /^(?:(?:technical|core|key|additional|relevant|professional) )?(?:education|education and training|skills|tools|projects|courses|certifications|interests|languages|awards|volunteer|references|training|objective)\s*(?::|$)/i
const employment = /^(?:(?:work|professional|relevant|industry|employment|career|job) )?(?:experience|employment|history|work experience)[: ]*$/i

function employmentHistory(resume:string, today:Date) {
  const claims: Claim[] = [], roles: Interval[] = []
  const now = today.getUTCFullYear()*12 + today.getUTCMonth()
  let current:Interval|undefined, previous = '', skip = false, inWork = false
  for (const line of lines(resume).slice(0,200)) {
    if (ignore.test(line) || employment.test(line) || sections.test(line)) {
      current = undefined
      previous = ''
      inWork = employment.test(line)
      skip = !inWork && !/^(?:summary|profile|qualifications)/i.test(line)
      continue
    }
    if (skip || line.length > 420) continue
    const match = line.match(period)
    if (hasContact(match ? line.replace(match[0],'') : line)) continue
    if (match) {
      const start = Number(match[2])*12 + monthOf(match[1])
      const end = match[3] ? now : Number(match[5])*12 + monthOf(match[4])
      // Bare year ranges need an employment section or a recognizable job title.
      const label = line.replace(match[0], '').replace(/[|,·–—-]/g,'').trim() || previous
      const role = /\b(?:engineer|designer|specialist|manager|consultant|developer|analyst|technician|nurse|assistant|teacher|coordinator|intern|associate|accountant|supervisor|representative|administrator|director|officer|mechanic|clerk|cashier|operator|lead)\b/i
      if (current && label === previous && current.context.at(-1) === previous) current.context.pop()
      current = undefined
      if ((inWork || role.test(label)) && end > start && end <= now && end - start <= 960 &&
          !/\b(?:university|college|school|degree|bachelor|master['’]s|graduation|diploma)\b/i.test(label)) {
        current = {start,end,line,context:[label]}
        roles.push(current)
      }
      previous = ''
      continue
    }
    // Keep separate duration claims scoped to their own subject.
    for (const clause of durationClauses(line)) {
      const months = duration(clause)
      if (months && !/\b(?:seeking|looking for|expected|goal|requires?|aspire|want to|plan to|will have)\b/i.test(clause)) {
        claims.push({text:supportedText(clause), months, line})
      }
    }
    if (current) current.context.push(supportedText(line))
    previous = line
  }
  return {claims, roles}
}

const generic = /^(?:years?|months?|yrs?|mos?|experience|minimum|preferred|required|requirements?|professional|industry|field|equivalent|direct|hands|practical|plus|essential|mandatory|total|combined|overall|prior|relevant|must|senior|junior|mid|level|full|time|working|role|positions?|more|background|career|least|qualifications?)$/i
function scope(need:string, labels:string[]) {
  if (labels.length) return (s:string) => {
    const matches = found(s)
    return labels.every(label => matches.some(skill => skill.label === label))
  }
  // With no dictionary skill, require the actual subject words. A generic
  // experience requirement can use total employment, never vice versa.
  const subject = terms(need.replace(quantity,' ')).filter(t=>!generic.test(t) && !words.includes(t)).map(stem)
  return (s:string) => {
    const available = terms(s).map(stem)
    return subject.every(word=>available.includes(word))
  }
}

function elapsed(roles:Interval[]) {
  let last = 0, months = 0
  for (const {start,end} of roles.sort((a,b)=>a.start-b.start)) {
    months += Math.max(0,end-Math.max(last,start))
    last = Math.max(last,end)
  }
  return months
}

function label(months:number) {
  const y = Math.floor(months/12), m = months%12
  return [y ? y+(y===1?' year':' years') : '',m ? m+(m===1?' month':' months') : ''].filter(Boolean).join(' ')
}

export function experienceChecks(resume:string, today:Date) {
  let history: ReturnType<typeof employmentHistory> | undefined
  return (need:string, labels:string[]):DurationCheck|null => {
    const minimum = duration(need)
    if (!minimum) return null
    history ??= employmentHistory(resume,today)
    const relevant = scope(need,labels)
    const declared = history.claims.filter(c=>relevant(c.text)).sort((a,b)=>b.months-a.months)[0]
    const related = declared ? [] : history.roles.filter(role=>relevant(role.context.join('\n')))
    const months = declared?.months ?? (elapsed(related) || null)
    const source = declared ? 'Stated' : months ? 'Dated roles' : 'Unknown'
    const example = declared?.line ?? related[0]?.line ?? ''
    const dates = [...new Set(related.map(role=>role.line))]
    const compare = !months ? 'No matching duration found.'
      : declared ? label(months)+' stated.' : 'About '+label(months)+' in related roles. Check the time spent on this work.'
    const summary = label(minimum)+' requested. '+compare
    return {minimum,months,source,example,dates,summary}
  }
}
