import type {Draft} from '../workspace-data.mts'
import type {ApplicationDetails} from '../writing.mts'
import {useEditor, DraftStatus, EditControls, type EditorProps} from './editor.tsx'
import {Action, ExportTools, Icon, PolishTools} from './shared.tsx'

const descriptions = {
  letter: 'Add a personal reason for applying, then refresh your draft.',
  interview: 'Edit your prep notes here or add a response from practice.',
  improve: 'Work through the highest-impact changes first. Only add details you can verify.'
}

type Props = EditorProps & {
  tool: keyof typeof descriptions
  icon: string
  title: string
  details: ApplicationDetails
  draft: Draft
  ai: boolean
  cloud: boolean
  onDetail: (key: keyof ApplicationDetails, text: string) => void
}

const fields = [
  ['title', 'Job title', 'e.g. Data Analyst'],
  ['company', 'Company', 'Company name'],
  ['name', 'Your name', 'Full name']
] as const

export function Writing({tool, icon, title, details, draft, undo, redo, revision, checkpoint, ai, cloud, onDraft, onDetail}: Props) {
  const editor = useEditor(draft.text, onDraft, revision, checkpoint)
  return <div className="studioWrap">
    <div className="sidebar">
      <div className="panel details">
        <h3>Application details</h3>
        {fields.map(([id, label, placeholder]) => <label key={id}>{label}
          <input className="input" type="text" id={'d' + id} defaultValue={details[id]}
            onInput={event => onDetail(id, event.currentTarget.value)} maxLength={110} placeholder={placeholder}/>
        </label>)}
        <label>Why this role?
          <textarea className="input" id="ddetail" rows={3} placeholder="One sentence in your own words"
            maxLength={550} defaultValue={details.detail} onInput={event => onDetail('detail', event.currentTarget.value)}/>
        </label>
        <Action action="refresh" icon="refresh-cw" variant="soft">Refresh draft</Action>
      </div>
    </div>
    <div className="panel editor">
      <div className="row">
        <h2><span className="iconbox"><Icon name={icon} size={21}/></span>{title}</h2>
        <span className="tag Strong">{editor.edited ? 'Edited draft' : draft.source}</span>
      </div>
      <p>{descriptions[tool]}</p>
      {tool === 'interview' && <div className="practiceEntry">
        <span className="iconbox"><Icon name="messages-square" size={21}/></span>
        <div><b>Mock interview</b><small>Practice questions for this role and get feedback on your answers.</small></div>
        <Action action="practice" icon="circle-play" variant="soft">Practice</Action>
      </div>}
      <div className="row editBar">
        <span id="draftCount" className="meta">{editor.count}</span>
        <EditControls undo={undo} redo={redo}/>
      </div>
      <textarea {...editor.input}
        placeholder="Include detailed work or project bullets on your resume to create a rewrite, or type your own here."/>
      {editor.modified && <DraftStatus/>}
      <div className="row"><ExportTools/><PolishTools ai={ai}/></div>
      <p className="footnote">Polish draft uses editing rules on your device. {cloud && 'Cloud AI is optional and sends only text you review. '}Check the details before submitting.</p>
      <div className="tools"><Action action="tool" value="rewrite" icon="file-pen-line">Review resume</Action></div>
    </div>
  </div>
}
