import {postingKey, postingURL} from './job-links.mts'
import {checkWorkspace, isRecord, type Job, type Workspace} from './workspace-data.mts'
import {jobCharacterLimit, resumeCharacterLimit} from './resume-text.mts'

export const backupLimitMB = 50

// Accept the original JSON export. Do not import account identity, credentials,
// auto-open preferences or arbitrary extra fields from another installation.
export async function readBackup(file: Pick<File, 'size' | 'text'>): Promise<Workspace> {
  if (file.size > backupLimitMB * 1024 * 1024) throw Error('backup-size')
  const raw = await file.text()
  const input: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))
  if (!isRecord(input)) throw Error('invalid-data')
  const data = checkWorkspace({jobs: input.jobs, ver: input.versions})
  const ver = data.ver.map(({id, name, date, score, r, j, file, sample, details, drafts}) => {
    if (!name.trim() || !Number.isFinite(Date.parse(date))
        || r.length > resumeCharacterLimit || j.length > jobCharacterLimit) throw Error('invalid-data')
    const fields = Object.fromEntries(Object.entries(details)
      .filter(([key]) => ['title', 'company', 'name', 'detail'].includes(key)))
    const writing = Object.fromEntries(Object.entries(drafts)
      .map(([key, {text, source}]) => [key, {text, source}]))
    return {id, name, date, score, r, j, file, sample, details: fields, drafts: writing}
  })
  const jobs = data.jobs.map(({id, title, company, date, stage, closedFrom, url, placeholder, source, notes, next, ver, score}) => {
    if (!Number.isFinite(Date.parse(date)) || (url && !postingURL(url))) throw Error('invalid-data')
    return {id, title, company, date, stage, ...(closedFrom && {closedFrom}), url, placeholder, source, notes, next, ver, score}
  })
  return {jobs, ver}
}

export function planRestore(current: Workspace, backup: Workspace) {
  const ids = new Set(current.ver.map(row => row.id))
  const ver = backup.ver.filter(row => !ids.has(row.id))
  for (const row of ver) ids.add(row.id)
  const jobIds = new Set(current.jobs.map(row => row.id))
  const links = new Set(current.jobs.flatMap(row => row.url ? [postingKey(row.url)] : []))
  const jobs: Job[] = []
  let unlinked = 0
  for (const job of backup.jobs) {
    const link = job.url && postingKey(job.url)
    if (jobIds.has(job.id) || (link && links.has(link))) continue
    if (link) links.add(link)
    if (job.ver && !ids.has(job.ver)) {
      jobs.push({...job, ver: ''})
      unlinked++
    } else jobs.push(job)
  }
  const skipped = backup.ver.length + backup.jobs.length - ver.length - jobs.length
  return {ver, jobs, skipped, unlinked}
}

// The guest store predates account sync and uses two keys. Check for stale
// tabs first, then undo the first write if the second exceeds browser quota.
export function saveGuestRestore(storage: Storage, owner: string, before: Workspace, after: Workspace) {
  const changes = (['ver', 'jobs'] as const).map(key => {
    const slot = 'rm3:' + owner + ':' + key
    const previous = storage.getItem(slot)
    if (JSON.stringify(JSON.parse(previous ?? '[]')) !== JSON.stringify(before[key])) throw Error('conflict')
    return {slot, previous, next: JSON.stringify(after[key])}
  }).filter(({previous, next}) => (previous ?? '[]') !== next)
  const written = []
  try {
    for (const change of changes) {
      storage.setItem(change.slot, change.next)
      written.push(change)
    }
  } catch {
    for (const {slot, previous, next} of written) {
      if (storage.getItem(slot) !== next) continue
      if (previous === null) storage.removeItem(slot)
      else storage.setItem(slot, previous)
    }
    throw Error('storage-write')
  }
}
