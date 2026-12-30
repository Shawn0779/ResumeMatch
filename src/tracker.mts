import {postingURL} from './job-links.mts'
import {followUpDay} from './pipeline.mts'
import type {Job, Version} from './workspace-data.mts'

type Versions = ReadonlyMap<string, Pick<Version, 'name'>>
const versionName = (job: Job, versions: Versions) => job.ver ? versions.get(job.ver)?.name : undefined

export const orders = ['Recent', 'Follow-up', 'Company', 'Top score'] as const
export type JobOrder = typeof orders[number]

export function matchingJobs(jobs: Job[], versions: Versions, needle: string) {
  return needle ? jobs.filter(job => [job.title, job.company, job.source, job.url, job.notes, versionName(job, versions)]
    .join(' ').toLowerCase().includes(needle)) : jobs
}

// Sort a copy. Equal keys retain their original tracker order.
export function orderedJobs(jobs: Job[], order: JobOrder) {
  switch (order) {
    case 'Top score': return jobs.slice().sort((a,b) => (b.score ?? -1) - (a.score ?? -1))
    case 'Company':
    case 'Follow-up': {
      const keys = jobs.map(job => ({job, key: order === 'Company' ? job.company : followUpDay(job)}))
      const collator = new Intl.Collator('en', {sensitivity: 'base', numeric: true})
      keys.sort((a, b) => a.key && b.key ? collator.compare(a.key, b.key) : Number(!a.key) - Number(!b.key))
      return keys.map(row => row.job)
    }
    default: return jobs
  }
}

// Quote each field and keep spreadsheet formula prefixes literal, even after
// leading spaces or invisible controls. Files open as UTF-8 in Excel.
function cell(value: unknown) {
  const text = String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().replaceAll('"','""')
  return '"' + (/^[=+@\-＝＋＠－]/u.test(text) ? "'" : '') + text + '"'
}

export function jobsCsv(jobs: Job[], versions: Versions) {
  const rows = ['Job title,Company,Stage,Date added,Follow-up,Score (0-100),Resume version,Posting link']
  for (const job of jobs) {
    rows.push([job.title, job.company, job.stage, job.date, followUpDay(job), job.score,
      versionName(job, versions), postingURL(job.url)?.href].map(cell).join(','))
  }
  return '\ufeff' + rows.join('\r\n') + '\r\n'
}
