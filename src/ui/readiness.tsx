import {useState} from 'react'
import {applicationChecks, type Application, type Check} from '../readiness.mts'
import {ApplicationDownload, type DownloadPair} from './application-download.tsx'
import {Action, Icon} from './shared.tsx'

type Props = Application & {onDownload: DownloadPair; onEdit:(item:Check)=>void; onCompany:(name:string)=>void}
export function Readiness({onEdit,onCompany,onDownload,...inputs}: Props) {
  const [company,setCompany] = useState(inputs.company)
  const [editing,setEditing] = useState(false)
  const items = applicationChecks({...inputs,company})
  const issues = items.filter(item=>!item.pass).length
  return <div className="readiness">
    <div className="readySummary" role="status">
      <Icon name={issues?'list-checks':'circle-check-big'} size={26}/>
      <div><b>{issues ? issues+(issues===1?' item':' items')+' to review' : 'All checks passed'}</b>
        <small>{inputs.letter===undefined?'Resume only. No cover letter draft.':'Resume and cover letter drafts'}</small>
      </div>
    </div>
    <ul>{items.map(item=><li key={item.label} className={item.pass?'passed':'attention'}>
      <Icon name={item.pass?'circle-check':'circle-alert'} size={20}/>
      <div><b>{item.label}</b><small>{item.message}</small></div>
      {item.target==='company' ? <button className="link" type="button" onClick={()=>setEditing(!editing)}>
        {editing?'Cancel':'Edit company'}</button>
      : !item.pass && <button type="button" className="link" onClick={()=>onEdit(item)}>
        {item.target==='letter'?'Edit letter':'Edit resume'}</button>}
      {item.target==='company' && editing && <form onSubmit={event=>{
        event.preventDefault()
        const value = new FormData(event.currentTarget).get('company')?.toString().trim()
        if (!value) return
        setCompany(value)
        onCompany(value)
        setEditing(false)
      }}>
        <input className="input" autoFocus aria-label="Company" placeholder="Company name" name="company"
          defaultValue={company} maxLength={110} required pattern=".*\S.*"/>
        <button type="submit" className="soft">Save</button>
      </form>}
    </li>)}</ul>
    <small>These checks run on your device. Review names, dates and claims yourself before sending.</small>
    <ApplicationDownload resume={inputs.resume} letter={inputs.letter} onDownload={onDownload}/>
    <div className="tools end"><Action action="close" variant="primary">Done</Action></div>
  </div>
}
