import type {ScanReport} from './engine.mts'
type Line = {text: string; changed: boolean}
type Skill = {label: string; hit: boolean}

// Consume one occurrence at a time. Moving a bullet keeps it unchanged, but a
// second copy of that bullet still needs to be highlighted.
function compareSide(lines: string[], other: string[]) {
  const available = new Map<string, number>()
  for (const text of other) {
    const key = text.trim()
    if (key) available.set(key, (available.get(key) ?? 0) + 1)
  }
  let count = 0
  const rows = lines.map((text): Line => {
    const key = text.trim()
    const remaining = available.get(key) ?? 0
    if (remaining) available.set(key, remaining - 1)
    const changed = !!key && !remaining
    if (changed) count++
    return {text, changed}
  })
  return {rows, count}
}

export function compareLines(original: string, draft: string) {
  const left = original.split(/\r\n?|\n/)
  const right = draft.split(/\r\n?|\n/)
  return {before: compareSide(left, right), after: compareSide(right, left)}
}

export function compareSkills(original: Skill[], draft: Skill[]) {
  const before = new Map(original.map(({label, hit}) => [label, hit]))
  const gained: string[] = [], lost: string[] = []
  for (const {label, hit} of draft) {
    const previous = before.get(label)
    if (previous === undefined || previous === hit) continue
    if (hit) gained.push(label)
    else lost.push(label)
  }
  return {gained, lost}
}

// A rewrite can add or lose an example without changing skill coverage.
export function compareSupport(original:ScanReport['reqSkills'], draft:ScanReport['reqSkills']) {
  const before = new Map(original.filter(skill=>skill.hit).map(skill=>[skill.label, skill.support]))
  const demonstrated: string[] = [], removed: string[] = []
  for (const {label, hit, support} of draft) {
    const earlier = before.get(label)
    if (!hit || !earlier || earlier === support) continue
    if (support === 'Demonstrated') demonstrated.push(label)
    if (earlier === 'Demonstrated') removed.push(label)
  }
  return {demonstrated, removed}
}

export function claimHints(original: string, edited: string) {
  const numbers = (text: string) => text.match(/(?:[$€£])?\d+(?:[,.]\d+)*(?:%|[kKmM]\b)?/g) ?? []
  const seen = new Set(numbers(original))
  const extra = [...new Set(numbers(edited))].filter(n => !seen.has(n))
  const warnings = []
  if (extra.length) warnings.push('Check new numbers against your records (' + extra.slice(0, 6).join(', ') + ').')
  if (/\[(?:email|phone|name|contact|address)\]/i.test(edited)) warnings.push('Replace contact placeholders before using this draft.')
  if (edited.length < original.length * .65) warnings.push('This version is much shorter. Check for missing sections.')
  return warnings.join(' ')
}
