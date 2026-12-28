import {useState} from 'react'
import {composeResume, layouts, type ResumeFields} from '../builder.mts'
import {resumeCharacterLimit, validResume, wordLabel} from '../resume-text.mts'
import type {Appearance} from '../resume-style.mts'
import {FormatControls, Paper, Templates} from './resume-paper.tsx'
import {Icon} from './shared.tsx'

const hints = {
  summary: 'What do you do, and who benefits from your work?',
  experience: 'Role | Employer | Dates\n• Describe an action and its result.\n\nStart each role on a new line.',
  skills: 'Tools, languages and skills you can demonstrate',
  projects: 'Project | Dates\n• Explain what you built and your contribution.',
  education: 'Degree or program | School | Dates',
  certifications: 'Credential | Issuer | Year'
}
const blank: ResumeFields = {name:'',contact:'',summary:'',experience:'',skills:'',projects:'',education:'',certifications:''}

type Props = {
  replacing: boolean
  initial: Appearance
  onUse: (text:string, style:Appearance)=>void
  onDownload: (text:string, style:Appearance)=>void
}
export function Builder({replacing, initial, onUse, onDownload}: Props) {
  const [style,setStyle] = useState(initial)
  const layout = style.design
  const [fields,setFields] = useState(blank)
  const [confirm,setConfirm] = useState(false)
  const [preview,setPreview] = useState(false)
  const [attempted,setAttempted] = useState(false)
  const update = (name:keyof ResumeFields, value:string)=>setFields({...fields,[name]:value})
  const text = composeResume(fields,layout)
  const body = layouts[layout].map(k=>fields[k]).join(' ')
  const contentError = !fields.name.trim() ? 'Add your name.'
    : !validResume(body) ? 'Add at least four words and 25 characters about your experience, education or skills.'
    : text.length > resumeCharacterLimit ? 'Shorten your resume to 40,000 characters.'
    : ''
  const error = contentError || (replacing && !confirm ? 'Confirm you want to replace the current resume text.' : '')
  return <form className="builder" autoComplete="off" onSubmit={event=>{
    event.preventDefault()
    setAttempted(true)
    if (!error) onUse(text,style)
  }}>
    <p>Choose a template to set the section order and style. Empty sections stay out of your resume.</p>
    <Templates style={style} setStyle={setStyle} builder/>
    <FormatControls style={style} setStyle={setStyle}/>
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
        <div className="row"><h3>{text?'Preview':'Example'}</h3><small>{text?wordLabel(text):'Replaced as you type'}</small></div>
        <Paper text={text} style={style}/>
      </section>
    </div>
    <div className="builderFooter">
      {replacing && <label><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.currentTarget.checked)}/> Replace the resume in the scanner. Keep the job description.</label>}
      {attempted && error && <p role="alert" className="error on">{error}</p>}
      <div className="row"><small>Unsaved edits are lost on close.</small>
        <button type="button" className="link" disabled={!!contentError}
          onClick={()=>onDownload(text,style)}><Icon name="file-down"/>DOCX</button>
        <button className="primary" type="submit">Use resume<Icon name="chevron-right"/></button>
      </div>
    </div>
  </form>
}
