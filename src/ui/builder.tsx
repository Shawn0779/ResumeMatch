import {useState} from 'react'
import {composeResume, layouts, type Layout, type ResumeFields} from '../builder.mts'
import {resumeCharacterLimit, validResume, wordLabel} from '../resume-text.mts'
import {Icon} from './shared.tsx'

const hints = {
  summary: 'What do you do, and who benefits from your work?',
  experience: 'Role | Employer | Dates\n• Describe an action and its result.\n\nStart each role on a new line.',
  skills: 'Tools, languages and skills you can demonstrate',
  projects: 'Project | Dates\n• Explain what you built and your contribution.',
  education: 'Degree or program | School | Dates',
  certifications: 'Credential | Issuer | Year'
}
const introductions = {
  Professional: 'Lead with your work history.',
  'Skills first': 'Show skills and credentials before roles.',
  Student: 'Put education and projects first.'
}
const blank: ResumeFields = {name:'',contact:'',summary:'',experience:'',skills:'',projects:'',education:'',certifications:''}

export function Builder({replacing, onUse}: {replacing: boolean; onUse: (text:string)=>void}) {
  const [layout,setLayout] = useState<Layout>('Professional')
  const [fields,setFields] = useState(blank)
  const [confirm,setConfirm] = useState(false)
  const [preview,setPreview] = useState(false)
  const [attempted,setAttempted] = useState(false)
  const update = (name:keyof ResumeFields, value:string)=>setFields({...fields,[name]:value})
  const text = composeResume(fields,layout)
  const body = layouts[layout].map(k=>fields[k]).join(' ')
  const error = !fields.name.trim() ? 'Add your name.'
    : !validResume(body) ? 'Add at least four words and 25 characters about your experience, education or skills.'
    : text.length > resumeCharacterLimit ? 'Shorten your resume to 40,000 characters.'
    : replacing && !confirm ? 'Confirm you want to replace the current resume text.' : ''
  return <form className="builder" autoComplete="off" onSubmit={event=>{
    event.preventDefault()
    setAttempted(true)
    if (!error) onUse(text)
  }}>
    <p>Choose a single-column template. Empty sections stay out of the resume.</p>
    <div className="templateChoices" role="group" aria-label="Resume template">
      {(Object.keys(layouts) as Layout[]).map(style => <button key={style} type="button"
        aria-pressed={layout===style} onClick={()=>setLayout(style)}>
        <span aria-hidden="true" className="miniPage"><i/><i/><i/><i/><i/></span>
        <span>{style}<small>{introductions[style]}</small></span>
      </button>)}
    </div>
    <button className="togglePreview link" type="button" aria-pressed={preview} onClick={()=>setPreview(!preview)}>
      <Icon name={preview?'pencil-line':'eye'}/>{preview?'Edit sections':'Preview resume'}
    </button>
    <div className={'builderGrid'+(preview?' previewing':'')}>
      <div className="builderFields">
        <label>Full name<input value={fields.name} className="input" maxLength={110} placeholder="Your name" aria-required
          onChange={e=>update('name',e.currentTarget.value)}/></label>
        <label>Contact details<input value={fields.contact} className="input" maxLength={450} placeholder="Email · Phone · City · Portfolio"
          onChange={e=>update('contact',e.currentTarget.value)}/></label>
        {layouts[layout].map(key=><label key={key}>{key[0]!.toUpperCase()+key.slice(1)}
          <textarea className="input" value={fields[key]} rows={key==='experience'?5:2} maxLength={resumeCharacterLimit}
            placeholder={hints[key]} onChange={e=>update(key,e.currentTarget.value)}/>
        </label>)}
      </div>
      <section className="builderPreview">
        <div className="row"><h3>Preview</h3><small>{wordLabel(text)}</small></div>
        <div className="paperPreview" role="region" tabIndex={0} aria-label="Resume preview">
          {text ? text.split('\n').map((line,i)=> <div key={i} className={i===0 && fields.name.trim()?'paperName':
            layouts[layout].some(k=>k.toUpperCase()===line)?'paperHeading':''}>{line || '\u00a0'}</div>)
            : <p>Your resume will appear here as you type.</p>}
        </div>
      </section>
    </div>
    <div className="builderFooter">
      {replacing && <label><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.currentTarget.checked)}/> Replace the resume in the scanner. Keep the job description.</label>}
      {attempted && error && <p role="alert" className="error on">{error}</p>}
      <div className="row"><small>Closing discards this form.</small>
        <button className="primary" type="submit">Use resume<Icon name="chevron-right"/></button>
      </div>
    </div>
  </form>
}
