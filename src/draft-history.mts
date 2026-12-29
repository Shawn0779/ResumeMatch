import type {Draft} from './workspace-data.mts'

// Only the active draft owns its trail. Snapshots hold text and source, never
// a cached scan or another trail. Saving/cloning a draft starts a fresh trail.
type Trail = {past: Draft[]; future: Draft[]; type?: string; end?: number; time?: number}
const trails = new WeakMap<Draft, Trail>()
export const historyLimit = 25

export function historyState(doc: Draft) {
  const trail = trails.get(doc)
  return {undo: !!trail?.past.length, redo: !!trail?.future.length}
}

function move(trail: Trail, doc: Draft, next: Draft) {
  trails.delete(doc)
  trails.set(next, trail)
  return next
}

export function rememberEdit(doc: Draft, next: Draft, type = '', end = 0, time = Date.now()) {
  if (doc.text === next.text) return doc
  const trail: Trail = trails.get(doc) ?? {past: [], future: []}
  // Merge contiguous typing or deletion. Paste, replacement and application
  // actions (including polish and practice answers) always begin a new step.
  const delta = next.text.length - doc.text.length
  const start = type === 'deleteContentForward' ? end : end - delta
  const adjacent = type === trail.type && start === trail.end && time - (trail.time ?? 0) < 900
  if (!adjacent) {
    trail.past.push({...doc})
    if (trail.past.length > historyLimit) trail.past.shift()
  }
  trail.future.length = 0
  trail.type = /^(insertText|insertCompositionText|deleteContentBackward|deleteContentForward)$/.test(type) ? type : undefined
  trail.end = end
  trail.time = time
  return move(trail, doc, next)
}

export function stepDraft(doc: Draft, redo: boolean) {
  const trail = trails.get(doc)
  if (!trail) return
  const next = (redo ? trail.future : trail.past).pop()
  if (!next) return
  const destination = redo ? trail.past : trail.future
  destination.push({...doc})
  trail.type = undefined
  return move(trail, doc, next)
}
