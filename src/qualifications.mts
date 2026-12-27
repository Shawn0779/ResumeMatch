import {found, hasContact, lines, snippets, supportedText, terms} from './language.mts'
import {duration} from './experience.mts'
import type {Priority} from './scoring.mts'

// Section labels apply to subsequent bullets. An explicit qualifier on a bullet
// only changes that clause, never the default for the rest of the posting.
const mandatory = /\b(?:required|requires?|requirements?|must(?:[ -]have)?|mandatory|minimum|essential|need to have)\b/i
const desirable = /\b(?:prefer(?:red|ably)?|desirable|desired|nice[ -]to[ -]have|good to have|optional|bonus|advantageous|a plus|a bonus|an asset|ideal(?:ly)?)\b/i
const section = /^(?:(?:minimum|required|basic|key|core|essential|mandatory|preferred|desired|additional|optional|bonus|technical|other|general)\s+){0,2}(?:skills(?: and experience)?|qualifications|requirements|tools|experience|criteria|responsibilities|duties|job description|education|the role|about us|what you(?:'|’)ll do|what we offer|what you bring|what we(?:'|’)re looking for|who you are|your impact|you will|what you need|must[ -]haves?|nice[ -]to[ -]haves?|required|preferred|optional|bonus|essentials?)$/i
const splitClause = /(?:;|(?:,\s*)?\bbut\b\s+|(?<=\b(?:required|essential|mandatory|preferred|optional|desired|a plus|necessary|needed)\)?)(?:\s*,\s*(?:and )?|\s+and\s+)|(?:,|\band\b)\s*(?=(?:preferably|preferred|required|optional|bonus|ideally|nice[ -]to[ -]have|must have|\d+\+?\s+years?)\b))\s*/i

function priority(text: string, fallback: Priority): Priority {
  if (desirable.test(text)) return 'Preferred'
  if (mandatory.test(text) || (fallback === 'General' && /\bat least\b/i.test(text))) return 'Required'
  return fallback
}

// Split when a qualification changes priority mid-sentence, but preserve
// ordinary comma-separated lists such as "SQL, Excel and Python required".
function clauses(line:string, group:Priority) {
  return line.split(splitClause).flatMap(part => {
    const result:string[] = []
    let buffer = ''
    let current = group
    for (const chunk of part.split(/,\s*/)) {
      const next = priority(chunk, current)
      if (buffer && current !== 'General' && current !== next) {
        result.push(buffer)
        buffer = ''
      }
      current = next
      buffer += (buffer ? ', ' : '') + chunk
    }
    if (buffer) result.push(buffer)
    return result
  })
}

export type PostingRow = {need: string; priority: Priority}

export function postingRows(job: string, title: string, company: string) {
  const rows: PostingRow[] = []
  const byText = new Map<string, PostingRow>()
  let group: Priority = 'General'
  for (let line of lines(job)) {
    if (hasContact(line) || /^(?:company|job title|role|position|employer|organization|location|salary|pay range|benefits)\s*:/i.test(line)) continue
    const prefix = line.split(/[:–—]/, 1)[0]?.trim() || ''
    if (section.test(prefix)) {
      group = /^(?:must[ -]haves?|basic qualifications|essentials?|what you need)$/i.test(prefix) ? 'Required'
        : /^nice[ -]to[ -]haves?$/i.test(prefix) ? 'Preferred' : priority(prefix, 'General')
      line = line.slice(prefix.length).replace(/^[\s:–—]+/, '')
    }
    if (!line || /^(?:we are (?:a|an) |we.re looking for|about us:|full[ -]time\b|salary\b|pay range\b)/i.test(line)) continue
    if (title && company && line.startsWith(title) && line.endsWith(company) && !mandatory.test(line) && !desirable.test(line) && !duration(line)) continue
    if (line === title && !mandatory.test(line) && !desirable.test(line) && !duration(line) &&
        (roleLevel(line) || (line.split(/\s+/).length <= 4 && !found(line).length))) continue
    if (line === company) continue
    for (const part of clauses(line,group)) {
      for (const need of snippets(part)) {
        const supported = supportedText(need)
        if (!supported || !terms(supported).length && !duration(supported) && !found(supported).length) continue
        const weight = priority(need, group)
        const key = need.toLowerCase().replace(/[.!:]+$/, '')
        const previous = byText.get(key)
        if (previous) {
          if (weight === 'Required' || previous.priority === 'General') previous.priority = weight
          continue
        }
        const row = {need, priority: weight}
        byText.set(key, row)
        rows.push(row)
      }
    }
  }
  // Keep explicit qualifications in the comparison even on verbose postings.
  if (rows.length <= 32) return rows
  const priorities = rows.filter(row => row.priority === 'Required')
  const included = new Set([...priorities, ...rows].slice(0,32))
  return rows.filter(row => included.has(row))
}

const levelPattern = /^(?:current (?:role|title):\s*)?(?:a |an )?(senior|sr\.?|junior|jr\.?|entry[ -]level|mid[ -]level|staff|principal|lead|intern|director|manager|head of|vp|vice president)(?:[ -]level)?(?=\s|$|[,|:])/i
const titleWord = /\b(?:engineer|developer|designer|analyst|manager|director|consultant|specialist|coordinator|associate|scientist|accountant|architect|technician|technologist|supervisor|nurse|teacher|assistant|representative|administrator|recruiter|pharmacist|mechanic|electrician|writer|officer|clerk|cashier|buyer|planner|researcher|strategist|counsel|auditor|intern|chef|editor|producer|operator|marketer|therapist|instructor|lead|advisor)\b/i

function roleLevel(line:string) {
  const title = line.split(/\s+(?:at|\||—|–|-)\s+|,|\s+with\s+/i)[0]?.trim() || ''
  if (/^lead (?:a |an |the |our |teams?\b|cross[ -]functional)/i.test(title) || title.length > 72 || !titleWord.test(title) || /[!?]$/.test(title)) return ''
  const marker = title.match(levelPattern)?.[1]?.toLowerCase()
  if (marker) {
    if (/^(?:sr|senior)/.test(marker)) return 'Senior'
    if (/^(?:jr|junior)/.test(marker)) return 'Junior'
    return marker[0]!.toUpperCase() + marker.slice(1).replace(/^(ntry|id) /,'$1-')
  }
  if (/^(?:worked|supported|assisted|reported|helped|trained|managed|led|built|collaborated|partnered|met)\b/i.test(line)) return ''
  const suffix = title.match(/\b(Manager|Director|Supervisor|Intern|Lead)$/i)?.[1]
  return suffix ? suffix[0]!.toUpperCase()+suffix.slice(1).toLowerCase() : ''
}

// These are title signals, not an ordering of people. Never convert titles,
// graduation dates or a person's age into years of experience.
export function roleSignals(title:string, resume:string) {
  const target = roleLevel(title)
  if (!target) return null
  const options = []
  for (const line of lines(resume).slice(0,150)) {
    if (/^(?:education|skills|certifications|references)\b/i.test(line)) continue
    const level = roleLevel(line)
    if (level && !hasContact(line) && !/[.!?]$/.test(line) && !/\b(?:seeking|aspiring|wanted|desired|target)\b/i.test(line)) {
      options.push({level, line})
    }
  }
  return {target, resume: options.find(opt => opt.level === target) ?? options[0] ?? null}
}
