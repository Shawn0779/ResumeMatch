import {validResume} from './resume-text.mts'

export type Application = {resume:string; letter?:string; company:string; postingCompany:string; hasJob:boolean}
export type Check = {
  label:string; message:string; pass:boolean
  target:'rewrite'|'letter'|'company'
  start?:number; end?:number
}

const placeholder = /\[\s*(?:your |insert |enter |add |include |describe |company|employer|hiring |job |name|email|phone|address|position|role|date|city|school|degree|skill|title|metric|number|x+\b)[^\]\n]{0,100}\]|\{\{[^{}\n]{1,100}\}\}|<(?:(?:your |insert )?name|company|email|phone|job title)>|\b(?:TODO|TBD|FIXME|lorem ipsum|XXX+)\b|^(?:your name|company name|your email)$/im
const normalized = (name:string)=>name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function mentions(text:string,company:string) {
  return (' '+normalized(text)+' ').includes(' '+normalized(company)+' ')
}

// Only inspect explicit addressees and application language. Previous employers
// in work history are not application targets.
function otherCompany(text:string,company:string) {
  const patterns = [
    /^[ \t]*Dear[ \t]+(?!hiring[ \t]+team[,:!])(.{1,100}?)[ \t]+(?:hiring team|team|hiring manager)[,:!]/im,
    /\b(?:applying for |apply for )[^.!?\n]{1,120}?\bat[ \t]+((?:[^.!?\n]|\.(?=\w)){1,100})/i,
    /\b(?:opportunity to join|applying to|apply to)[ \t]+((?:[^.!?\n]|\.(?=\w)){1,100})/i
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    const found = match?.[1]?.trim()
    if (!match || !found || mentions(found,company) || /^(?:your |the |this )/i.test(found) || placeholder.test(found)) continue
    const start = match.index+match[0].lastIndexOf(found)
    return {start,end:start+found.length}
  }
  return null
}

export function applicationChecks({resume,letter,company,postingCompany,hasJob}: Application): Check[] {
  const checks: Check[] = []
  const email = /[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(resume)
  // Avoid treating date ranges such as 01.2022 - 11.2025 as a phone.
  const withoutDates = resume.replace(/\b\d{1,2}[.-]\d{4}[ \t]*[-–—][ \t]*\d{1,2}[.-]\d{4}\b/g,'')
  const phone = /(?:\d[ \t().-]*){9,15}/.test(withoutDates)
  const missing = [!email && 'email address',!phone && 'phone number'].filter(Boolean).join(' and ')
  if (!validResume(resume)) checks.push({label:'Resume length',message:'Add at least four words and 25–40,000 characters.',pass:false,target:'rewrite'})
  checks.push({label:'Contact details',message:missing ? 'Check your '+missing+'.' : 'Email and phone number found.',pass:!missing,target:'rewrite'})
  function unfinished(text:string,target:'rewrite'|'letter') {
    const hit = placeholder.exec(text)
    const empty = !text.trim()
    checks.push({target,label:target==='letter'?'Cover letter':'Resume text',pass:!hit && !empty,
      message:empty?'The draft is empty.':hit?'Replace “'+hit[0]+'”.':'No common placeholders found.',
      start:hit?.index,end:hit ? hit.index+hit[0].length : undefined})
  }
  unfinished(resume,'rewrite')
  if (letter!==undefined) unfinished(letter,'letter')
  const name = company.trim()
  if (hasJob || letter!==undefined || name) {
    const missing = !normalized(name) || placeholder.test(name)
    const different = !!postingCompany && normalized(postingCompany)!==normalized(name)
    checks.push({label:'Company name',target:'company',pass:!missing && !different,
      message:missing?'Add the company you’re applying to.':different?
        'Your details say “'+name+'”. The posting appears to say “'+postingCompany+'”.':name})
    if (!missing) {
      for (const [target,text] of [['rewrite',resume],['letter',letter]] as const) {
        if (!text?.trim()) continue
        const conflict = otherCompany(text,name)
        if (target==='rewrite' && !conflict) continue
        const found = !conflict && mentions(text,name)
        checks.push({label:target==='rewrite'?'Resume target':'Letter recipient',target,pass:found,
          message:conflict?'Check the company here against “'+name+'”.':found?'Found “'+name+'”.':'Couldn’t find “'+name+'” in the letter.',
          ...conflict})
      }
    }
  }
  return checks
}
