import {useState} from 'react'
import {validResume} from '../resume-text.mts'
import {Icon} from './shared.tsx'

export type DownloadPair = (resume:string, letter:string)=>void
type Props = {resume:string; original?:string; letter?:string; onDownload:DownloadPair}

export function ApplicationDownload({resume,original,letter,onDownload}:Props) {
  const [useOriginal,choose] = useState(false)
  if (!letter?.trim()) return null
  const selected = useOriginal && original ? original : resume
  return <div className="applicationDownload">
    <div>
      <b>Application ZIP</b>
      <small>Resume and cover letter only, both in Word format.</small>
    </div>
    {original && <label>Resume to include
      <select className="input" value={useOriginal?'original':'draft'} onChange={e=>choose(e.target.value==='original')}>
        <option value="draft">Resume draft</option>
        <option value="original">Original resume</option>
      </select>
    </label>}
    {validResume(selected) ? <button type="button" className="soft" onClick={()=>onDownload(selected,letter)}>
      <Icon name="download"/>Download ZIP
    </button> : <small role="status">{original ? 'Finish your draft or select the original resume.' : 'Finish your resume to download both files.'}</small>}
  </div>
}
