import type {Job, Version} from '../workspace-data.mts'
import {pipeline, stages} from '../pipeline.mts'
import {Action, Icon} from './shared.tsx'

type Props = {
  jobs: Job[]; versions: Version[]; today: string; name: string; formatDate: (d: string) => string
  current: null | {title: string; sample: boolean; score: number | null; match: boolean}
}

function scoreLabel(score: number | null | undefined, match: boolean) {
  return score == null ? 'Review draft' : score + (match ? '% match' : '/100 ATS')
}

export function Dashboard({jobs, versions, formatDate, name, today, current}: Props) {
  const {applications, interviews, offers, rate, follow, counts} = pipeline(jobs)
  const recent = [...versions].sort((a,b) => Date.parse(b.date) - Date.parse(a.date)).slice(0,4)
  const totals = [
    ['Applications', applications, 'briefcase-business'], ['Interviews', interviews, 'messages-square'],
    ['Offers', offers, 'award'], ['Interview rate', rate === null ? '—' : rate + '%', 'chart-no-axes-column']
  ] as const
  return <div className="page dash">
    <div className="pageTop row">
      <div><h1>{name ? 'Welcome back, ' + name : 'Dashboard'}</h1>
        <p>{new Date(today+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</p></div>
      <div className="tools">
        <Action action="lab" variant="btn" icon="chart-no-axes-column">Match Lab</Action>
        <Action action="builder" variant="btn" icon="file-pen-line">Build a resume</Action>
        <Action action="nav" value="scan" variant="primary" icon="wand-sparkles">{current ? 'Continue scan' : 'Open Match Studio'}</Action>
      </div>
    </div>
    <section className="panel overview" aria-label="Application statistics">
      <dl>{totals.map(([label, value, icon]) => <div key={label}>
        <dt><Icon name={icon} size={17}/>{label}</dt><dd>{value}</dd>
      </div>)}</dl>
      <div className="row">
        <p>{follow[0]?.next && follow[0].next <= today
          ? 'Follow up on ' + follow[0].title + (follow[0].company ? ' at ' + follow[0].company : '') + '.'
          : offers ? 'Weigh pay, benefits and time off before choosing an offer.' : 'Plan your next conversation.'}</p>
        <div className="tools">
          <Action action="follow" variant="btn" icon="messages-square">Draft follow-up</Action>
          <Action action="offers" variant="btn" icon="award">Compare offers</Action>
        </div>
      </div>
      <details><summary>How the rate works<Icon name="chevron-down" size={16}/></summary>
        <p>Interviews and offers count toward your interview rate. We divide that total by all recorded applications, including closed jobs with a known application stage. Saved jobs and older closed jobs with no stage history are excluded.</p>
      </details>
    </section>
    <div className="dashGrid">
      <section className="panel">
        <div className="row"><h2>Application stages</h2><Action action="board" icon="panels-top-left">Open board</Action></div>
        <div className="stageChart">
          {stages.map(stage => {
            const total = counts.get(stage) ?? 0
            return <button type="button" key={stage} data-act="dashboardStage" data-value={stage}>
              {stage}<span><i style={{width: (total / Math.max(jobs.length,1))*100 + '%'}}/></span>
              <b>{total}</b>
            </button>
          })}
        </div>
        {!jobs.length && <p>Save your first posting in Job tracker to start tracking applications.</p>}
      </section>
      <section className="panel">
        <div className="row"><h2>Follow-ups</h2>{follow.length>0 && <Action action="schedule">Manage all ({follow.length})</Action>}</div>
        {follow.length ? follow.slice(0,5).map(job =>
          <button className="dashRow" type="button" key={job.id} data-act="editJob" data-value={job.id}>
            <span><b>{job.title}</b><small>{[job.company || job.source,job.stage].filter(Boolean).join(' · ')}</small></span>
            <time dateTime={job.next} className={job.next! < today ? 'late' : ''}>{job.next === today ? 'Today' :
              (job.next! < today ? 'Overdue · ' : '') + formatDate(job.next!)}</time>
          </button>) : <div className="dashEmpty"><span className="iconbox"><Icon name="calendar-clock"/></span>
            <h3>No follow-ups scheduled</h3><p>Set a follow-up date when you edit a job.</p>
            <Action action="allJobs">Go to Job tracker</Action></div>}
        {follow.length>0 && <Action action="calendar" icon="calendar-days" variant="btn">Export all follow-ups ({follow.length})</Action>}
      </section>
    </div>
    <section className="panel">
      <div className="row"><h2>Recent scans</h2><Action action="nav" value="history" icon="history">All versions</Action></div>
      {current && <button className="dashRow" type="button" data-act="nav" data-value="scan">
        <span className="iconbox"><Icon name="scan-line"/></span>
        <span><b>{current.title}</b><small>Current scan{current.sample && ' · Sample'}</small></span>
        <strong>{scoreLabel(current.score,current.match)}</strong><Icon name="chevron-right"/>
      </button>}
      {recent.map(v => <button className="dashRow" type="button" key={v.id} data-act="viewV" data-value={v.id}>
        <span className="iconbox"><Icon name="file-clock"/></span>
        <span><b>{v.name}</b><small>{formatDate(v.date)}{v.sample && ' · Sample'}</small></span>
        {v.score != null && <strong>{scoreLabel(v.score,!!v.j.trim())}</strong>}<Icon name="chevron-right"/>
      </button>)}
      {!recent.length && <p>Choose Save version after a scan to keep it here for later.</p>}
    </section>
  </div>
}
