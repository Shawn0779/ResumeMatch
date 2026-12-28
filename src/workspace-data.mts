import {directions, type WritingTool} from './prompts.mts'

// Stored field names are shared by existing device profiles and cloud accounts.
type SavedRow = {id: string; date: string; score?: number | null}
export type Job = SavedRow & {
  title: string
  company: string
  stage: string
  closedFrom?: 'Applied' | 'Interview' | 'Offer'
  url?: string | null
  placeholder?: boolean
  source?: string
  notes?: string
  next?: string
  ver?: string
}
export type Draft = {text: string; source: string}
export type Version = SavedRow & {
  name: string
  r: string
  j: string
  file?: string
  sample?: boolean
  remember?: boolean
  details: Record<string, string>
  drafts: Partial<Record<WritingTool, Draft>>
}
export type Workspace = {ver: Version[]; jobs: Job[]; displayName?: string}
export type Credentials = {email: string; password: string; create?: boolean; remember?: boolean}
export type AcceptRefresh = () => boolean

export const blankWorkspace = (): Workspace => ({ver: [], jobs: []})
export const accountBytes = (str: string) => new TextEncoder().encode(str)
export const normalizeEmail = (value: string) => value.trim().toLowerCase()

export function profileName(value: unknown) {
  if (typeof value !== 'string' || /[<>\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(value)) throw Error('invalid-name')
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ')
  if (Array.from(name).length > 60 || (name && !/[\p{L}\p{N}\p{So}]/u.test(name))) throw Error('invalid-name')
  return name
}

export function existingName(value: unknown) {
  try { return profileName(value ?? '') } catch { return '' }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validRow(row: unknown): row is Record<string, unknown> & SavedRow {
  return isRecord(row) && typeof row.id === 'string' && /^[\w-]{1,128}$/.test(row.id)
    && typeof row.date === 'string'
    && (row.score == null || (typeof row.score === 'number' && row.score >= 0 && row.score <= 100))
}

function validJob(row: unknown): row is Job {
  return validRow(row) && typeof row.title === 'string' && typeof row.company === 'string'
    && typeof row.stage === 'string' && (row.url == null || typeof row.url === 'string')
    && (row.closedFrom === undefined || row.closedFrom === 'Applied' || row.closedFrom === 'Interview' || row.closedFrom === 'Offer')
    && (row.placeholder === undefined || typeof row.placeholder === 'boolean')
    && ['notes', 'source', 'next', 'ver'].every(key => row[key] === undefined || typeof row[key] === 'string')
}

function validVersion(row: unknown): row is Version {
  return validRow(row) && typeof row.name === 'string' && typeof row.r === 'string' && typeof row.j === 'string'
    && (row.file === undefined || typeof row.file === 'string')
    && (row.remember === undefined || typeof row.remember === 'boolean')
    && (row.sample === undefined || typeof row.sample === 'boolean')
    && isRecord(row.details) && Object.values(row.details).every(field => typeof field === 'string')
    && isRecord(row.drafts) && Object.entries(row.drafts).every(([key, draft]) =>
      Object.hasOwn(directions, key) && isRecord(draft)
      && typeof draft.text === 'string' && typeof draft.source === 'string')
}

function validRows<T extends SavedRow>(rows: unknown, valid: (row: unknown) => row is T): rows is T[] {
  if (!Array.isArray(rows)) return false
  const seen = new Set<string>()
  for (const row of rows) {
    if (!valid(row) || seen.has(row.id)) return false
    seen.add(row.id)
  }
  return true
}

// Validate untrusted JSON before exposing a workspace to the UI. Preserve the
// original object, including extra fields from earlier versions.
function assertWorkspace(value: unknown): asserts value is Workspace {
  if (!isRecord(value) || !validRows(value.jobs, validJob) || !validRows(value.ver, validVersion)) {
    throw Error('invalid-data')
  }
  if (value.displayName !== undefined) profileName(value.displayName)
}

export function checkWorkspace(value: unknown): Workspace {
  assertWorkspace(value)
  return value
}
