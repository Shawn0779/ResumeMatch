import type {Job} from './workspace-data.mts'

export const stages = ['Saved','Applied','Interview','Offer','Closed']

// A closed posting alone doesn't imply an application. Keep its last known
// stage, so archiving a rejection doesn't artificially raise interview rates.
export function moveJob(job: Job, stage: string): Job {
  if (!stages.includes(stage) || job.stage === stage) return job
  const {closedFrom, ...next} = job
  const previous = next.stage
  if (stage === 'Closed' && (previous === 'Applied' || previous === 'Interview' || previous === 'Offer')) {
    return {...next, stage, closedFrom: previous}
  }
  return {...next, stage}
}

// A follow-up is a calendar day in the user's locale. UTC arithmetic prevents
// a change in local daylight saving time from moving it to a different day.
export function calendarDay(day: string, offset = 0): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return ''
  const date = new Date(day+'T00:00:00Z')
  if (!Number.isFinite(+date) || !date.toISOString().startsWith(day)) return ''
  date.setUTCDate(date.getUTCDate()+offset)
  return date.toISOString().slice(0,10)
}

export function followUpDay(job: Job): string {
  return job.stage !== 'Closed' && job.next ? calendarDay(job.next) : ''
}

export function pipeline(jobs: Job[]) {
  let applications = 0, interviews = 0, offers = 0
  const counts = new Map(stages.map(stage => [stage, 0]))
  const follow: Job[] = []
  for (const job of jobs) {
    counts.set(job.stage,(counts.get(job.stage) || 0) + 1)
    const last = job.stage === 'Closed' ? job.closedFrom : job.stage
    if (last === 'Offer') offers++
    if (last === 'Interview' || last === 'Offer') interviews++
    if (last === 'Applied' || last === 'Interview' || last === 'Offer') applications++
    if (followUpDay(job)) follow.push(job)
  }
  follow.sort((a,b)=>a.next!.localeCompare(b.next!))
  const rate = applications ? Math.round(100 * interviews / applications) : null
  return {applications, interviews, offers, rate, follow, counts}
}
