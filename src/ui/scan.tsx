import {wordLabel, resumeCharacterLimit, jobCharacterLimit, resumeLimitMB} from '../resume-text.mts'
import {memo, useRef, useState} from 'react'
import {Action, Icon} from './shared.tsx'

const Waves = memo(function Waves() {
  return <div className="art" aria-hidden="true">
    <svg className="wave" viewBox="0 0 1440 430" preserveAspectRatio="none" fill="none">
      <defs>
        <linearGradient id="blueLine"><stop stopColor="#568eff" stopOpacity=".43"/><stop offset=".32" stopColor="#659eff" stopOpacity=".29"/><stop offset=".69" stopColor="#669aff" stopOpacity="0"/></linearGradient>
 <linearGradient id="violetLine"><stop offset=".27" stopColor="#7791ff" stopOpacity="0"/><stop offset=".7" stopColor="#8184ff" stopOpacity=".32"/><stop offset="1" stopColor="#8884fa" stopOpacity=".52"/></linearGradient>
      </defs>
      <g strokeWidth=".85">{Array.from({length: 33}, (_, n) => {
        const i = n / 32
        return <g key={n}>
          <path d={'M-12 ' + (68+125*i) + ' C165 ' + (63+193*i) + ' 188 ' + (286-212*i) + ' 411 ' + (219+47*i) + ' S650 198 730 244'} stroke="url(#blueLine)"/>
          <path d={'M1452 ' + (43+164*i) + ' C1295 ' + (110+160*i) + ' 1261 ' + (206-216*i) + ' 1058 ' + (224+25*i) + ' S798 276 690 254'} stroke="url(#violetLine)"/>
        </g>
      })}</g>
    </svg>
  </div>
})

const paper = <svg className="paper" viewBox="0 0 104 90" fill="none" aria-hidden="true"><defs>
<linearGradient id="page" x1=".13" y1="0" x2=".8" y2=".96"><stop stopColor="white"/><stop offset="1" stopColor="#e3edff"/></linearGradient>
<linearGradient id="fold" x1="0" y1="0" x2="1" y2=".8"><stop stopColor="#bcd4ff"/><stop offset="1" stopColor="#709dff"/></linearGradient>
<linearGradient id="upload" x1="0" x2=".8" y2="1"><stop stopColor="#5c96ff"/><stop offset="1" stopColor="#164aff"/></linearGradient></defs>
<ellipse cx="53" cy="83" rx="38" ry="4" fill="#dce9ff" opacity=".75"/>
<g transform="rotate(-12 46 50)"><rect x="18" y="15" width="48" height="62" rx="8" fill="#aecbff" stroke="#88adff"/></g>
<g transform="rotate(6 58 46)"><path d="M37 5h27l16 16v47a8 8 0 0 1-8 8H37a8 8 0 0 1-8-8V13a8 8 0 0 1 8-8Z" fill="url(#page)" stroke="#84a9ff" strokeWidth="1.4"/><path d="M63 5v10a7 7 0 0 0 7 7h10L63 5" fill="url(#fold)"/><path d="M41 28h13M41 37h26M41 46h26M41 55h13" stroke="#98baff" strokeWidth="3.5" strokeLinecap="round"/></g>
<circle cx="74" cy="65" r="18.5" fill="url(#upload)" stroke="#f7faff" strokeWidth="3"/><path d="M74 73V57m-7 7 7-7 7 7" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg>

type Props = {
  resume: string
  job: string
  paste: boolean
  filename: string
  editing: boolean
  cloud: boolean
  errors: {r: string; j: string}
  onText: (key: 'r' | 'j', text: string) => void
  onFile: (file: File) => void
}

function ResumeInput({resume, paste, filename, errors, onText, onFile}: Props) {
  const picker = useRef<HTMLInputElement>(null)
  const [hover, setHover] = useState(false)
  return <section className={'card resume' + (errors.r ? ' invalid' : '')}
    onDragOver={event => {event.preventDefault(); setHover(true)}}
    onDragLeave={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHover(false)
    }}
    onDrop={event => {
      event.preventDefault()
      setHover(false)
      const file = event.dataTransfer.files[0]
      if (file) onFile(file)
    }}>
    <div className="row">
      <h2><span className="iconbox"><Icon name="file-text" size={21}/></span>Your resume</h2>
      {paste ? <Action action="upload" icon="upload">Upload file</Action>
        : <Action action="text" icon="text-cursor-input">Paste text</Action>}
    </div>
    <input hidden type="file" accept=".pdf,.docx,.txt" id="file" ref={picker} onChange={event => {
      const file = event.currentTarget.files?.[0]
      // Allow choosing the same file again after fixing it or retrying a failed import.
      event.currentTarget.value = ''
      if (file) onFile(file)
    }}/>
    {paste ? <div className="field">
      <textarea id="resume" spellCheck={false} autoCorrect="off" aria-label="Your resume" aria-describedby="rError"
        aria-invalid={!!errors.r} maxLength={resumeCharacterLimit} placeholder="Paste your resume text here…" value={resume}
        onInput={event => onText('r', event.currentTarget.value)}/>
      <div className="count">
        {filename && <span className="fname">{filename}</span>}
        <Action action="removeText">Clear</Action>
        <span id="rc">{wordLabel(resume)}</span>
      </div>
    </div> : <button className={'drop' + (hover ? ' hover' : '')} type="button"
      aria-label="Upload your resume" aria-describedby="rError" onClick={() => picker.current?.click()}>
      {paper}<b>Drag &amp; drop your resume here</b><small>PDF, DOCX or TXT · Up to {resumeLimitMB} MB</small>
      <span className="btn">Browse files</span>
    </button>}
    <p className="error" role="alert" id="rError">{errors.r}</p>
  </section>
}

function JobInput({job, errors, onText}: Props) {
  return <section className={'card job' + (errors.j ? ' invalid' : '')}>
    <div className="row">
      <div className="jobLabel">
        <h2><span className="iconbox"><Icon name="briefcase-business" size={21}/></span>Job description</h2>
        <small className="opt" id="jobHint">Optional</small>
      </div>
      <span id="pasteAction">{job ? <Action action="clearJob" icon="x">Clear</Action>
        : <Action action="paste" icon="clipboard-paste">Paste</Action>}</span>
    </div>
    <div className="field">
      <textarea id="job" spellCheck={false} autoCorrect="off" aria-label="Job description" maxLength={jobCharacterLimit}
        aria-describedby="jobHint jError" aria-invalid={!!errors.j} value={job}
        placeholder="Paste a job posting to see how your experience matches the requirements."
        onInput={event => onText('j', event.currentTarget.value)}/>
      <div className="count" id="jc">{job.length.toLocaleString('en-US')} / {jobCharacterLimit.toLocaleString('en-US')}</div>
    </div>
    <p className="error" role="alert" id="jError">{errors.j}</p>
  </section>
}

export function Scan(props: Props) {
  const {resume, job, editing, cloud} = props
  return <>
    <Waves/>
    <div className="hero">{editing ? <>
      <h1>Edit <span>inputs</span></h1>
      <p>Your current results and drafts stay available until you start a new scan.</p>
    </> : <>
      <h1>How well do you <span>match?</span></h1>
      <p>Compare your resume with a job description, spot missing skills and refine your draft.</p>
    </>}</div>
    <div className="content">
      <div className="scan-grid"><ResumeInput {...props}/><JobInput {...props}/></div>
      <div className="analyze">
        <button type="button" className="primary" data-act="analyze">
          <Icon name="sparkles" size={21}/><span id="analyzeLabel">{job.trim() ? 'Analyze match' : 'Scan resume'}</span>
        </button>
        <div className="sample">
          {editing ? <Action action="backToStudio" icon="chevron-left">Back to Match Studio</Action>
            : resume || job ? <Action action="reset" icon="rotate-ccw">Start over</Action>
            : <Action action="demo" icon="circle-play">Try a sample scan</Action>}
          <Action action="lab" icon="chart-no-axes-column">Match Lab</Action>
          <Action action="builder" icon="file-pen-line">Build a resume</Action>
        </div>
      </div>
      <button type="button" className="statusLine" data-act="privacy">
        <Icon name="shield-check" size={17}/>Free forever · {cloud ? 'Saved versions sync to your account.' : 'Scans stay on your device'}
      </button>
    </div>
  </>
}
