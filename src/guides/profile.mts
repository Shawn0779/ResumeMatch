type Details = Record<'role'|'skills'|'bio'|'work'|'result'|'target',string>

function sentence(text:string) {
  const clean = text.trim().replace(/\s+/g,' ')
  return clean && !/[.!?…]$/.test(clean) ? clean+'.' : clean
}
const list = (value:string) => {
  const seen = new Set<string>()
  return value.split(/[,;\n]+/).map(t=>t.trim()).filter(t=>{
    const key=t.toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// Use only the applicant's wording. Target skills inform prompts, never claims.
export function profileDraft(d:Details) {
  const skills = list(d.skills)
  const role = d.role.trim()
  const work = sentence(d.work)
  const result = sentence(d.result)
  const headline = [role,skills.slice(0,3).join(' · ')].filter(Boolean).join(' | ')
  const about = [sentence(d.bio),skills.length ? 'Skills: '+skills.join(', ') : ''].filter(Boolean).join('\n\n')
  const experience = [work,result].filter(Boolean).join(' ')
  const fields = [headline,about,experience]
  const text = fields.filter(Boolean).join('\n\n')
  const words = (s:string) => s.toLowerCase().replace(/[^\p{L}\p{N}+#.]+/gu,' ').replace(/\.(?= |$)/g,'').trim()
  const missing = list(d.target).filter(skill=>{
    const key=words(skill)
    return key && !(' '+words(text)+' ').includes(' '+key+' ')
  })
  const tips:string[] = []
  if (!role) tips.push('Lead with your current role or area of study.')
  if (!skills.length) tips.push('Choose up to three skills you can demonstrate for your headline.')
  if (skills.length>3) tips.push('Your headline uses the first three skills. Put the most relevant ones first.')
  if (!d.bio.trim()) tips.push('In About, describe who you help and what you enjoy solving.')
  if (!work || /^(responsible for|helped with|worked on)\b/i.test(work)) tips.push('Start your example with a precise action such as “Designed” or “Tested”.')
  if (!result) tips.push('Add a result you observed or a lesson you applied.')
  if (missing.length) tips.push('Not mentioned yet: '+missing.join(', ')+'. Add examples only for skills you have used.')
  if (!tips.length) tips.push('Review the facts, read the draft aloud and remove anything you would not share publicly.')
  return {fields,tips,text}
}

export function mount(doc:Document) {
  const get = (id:string)=>doc.getElementById(id)!
  const fields = Array.from(doc.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('.editor input,.editor textarea'))
  const copy = get('copy') as HTMLButtonElement
  const status = doc.querySelector<HTMLElement>('[role=status]')!
  const example = get('example') as HTMLButtonElement
  const examples = new Map<HTMLInputElement|HTMLTextAreaElement,string>()
  function show() {
    const {fields:parts,tips,text} = profileDraft(Object.fromEntries(fields.map(f=>[f.id,f.value])) as Details)
    parts.forEach((s,i)=>get('preview'+i).textContent = s || '—')
    get('tips').replaceChildren(...tips.map(t=>{
      const li=doc.createElement('li')
      li.textContent=t
      return li
    }))
    example.hidden=!examples.size && fields.some(f=>!!f.value)
    example.textContent=examples.size ? 'Remove example text' : 'Try an example'
    copy.disabled=!text
    status.textContent=''
    copy.onclick=async()=>{
      try {
        await navigator.clipboard.writeText(text)
        status.textContent='Profile copied.'
      } catch {
        status.textContent='Select the preview text and copy it manually.'
      }
    }
  }
  fields.forEach(f=>f.addEventListener('input',()=>{examples.delete(f);show()}))
  example.onclick=()=>{
    if (examples.size) {
      for (const [f,value] of examples) if (f.value===value) f.value=''
      examples.clear()
      show()
      fields[0]?.focus()
      return
    }
    const sample:Details={role:'Computer science student',skills:'Python, SQL, Data visualization',
      bio:'I build tools that help campus teams use their data.',work:'Built a dashboard to flag duplicate enrollments.',
      result:'Cut weekly review time from two hours to one.',target:'SQL, Python, Tableau'}
    fields.forEach(f=>examples.set(f,f.value=sample[f.id as keyof Details]))
    show()
    fields[0]?.focus()
  }
  show()
}
if (typeof document!=='undefined') mount(document)
