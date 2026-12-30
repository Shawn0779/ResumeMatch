import type {Job} from '../workspace-data.mts'

export type ScheduleProps = {
  mode:'schedule'
  jobs:Job[]
  today:()=>string
  formatDate:(date:string)=>string
  change:(job:Job,next:string)=>Job[] | undefined
}

export type ScheduleTools = Pick<typeof import('../pipeline.mts'), 'calendarDay' | 'pipeline'>

export function scheduleView(React:typeof import('react'), {calendarDay,pipeline}:ScheduleTools) {
  return function Schedule({jobs:initial,today,formatDate,change}: ScheduleProps) {
    const [jobs,setJobs] = React.useState(initial)
    const [undo,setUndo] = React.useState<{job:Job; date:string}>()
    const [message,say] = React.useState('')
    const notice = React.useRef<HTMLDivElement>(null)
    const {follow} = React.useMemo(()=>pipeline(jobs),[jobs])
    const day = today()
    const due = follow.filter(job=>job.next!<=day).length
    function update(job:Job,next:string,restore=false) {
      const rows = change(job,next)
      if (!rows) {
        say('Could not update the date. Reopen Follow-ups and try again.')
        return
      }
      setJobs(rows)
      setUndo(restore ? undefined : {job:rows.find(row=>row.id===job.id)!,date:job.next!})
      say(job.title + (next ? ' · Follow up '+formatDate(next) : ' · Marked done'))
      notice.current?.focus()
    }
    return <>
      <div className="row"><h3>{due} due · {follow.length-due} upcoming</h3>
        {follow.length>0 && <button className="btn" data-act="calendar">Export calendar</button>}
      </div>
      <div className="row dateUpdate" tabIndex={-1} ref={notice}>
        <span role="status">{message}</span>
        {undo && <button className="soft" onClick={()=>update(undo.job,undo.date,true)}>Undo</button>}
      </div>
      {!follow.length && <p>No pending follow-ups. Edit a job to set its next date.</p>}
      {follow.map(job=>{
        const date=job.next!
        return <details key={job.id+':'+date} className="dueRow">
          <summary>
            <span>{job.title}<small>{[job.company || job.source,job.stage].filter(Boolean).join(' · ')}</small></span>
            <time dateTime={date} className={date<day?'late':''}>{date===day?'Today':(date<day?'Overdue · ':'')+formatDate(date)}</time>
          </summary>
          <div className="tools">
            <button className="btn" data-act="follow" data-value={job.id}>Draft message</button>
            <button className="soft" data-act="editJob" data-value={job.id}>Edit job</button>
            <button className="primary" onClick={()=>update(job,'')}>Mark done</button>
          </div>
          <form className="tools" onSubmit={event=>{
            event.preventDefault()
            const next = calendarDay((event.currentTarget.elements.namedItem('next') as HTMLInputElement).value)
            if (next && date!==next) update(job,next)
          }}>
            <label>Follow-up date<input type="date" name="next" className="input" required defaultValue={date}/></label>
            <button className="btn">Change date</button>
          </form>
        </details>
      })}
    </>
  }
}
