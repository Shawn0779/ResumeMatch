// Keep this module free of DOM and Node APIs. It also runs inside the scan worker.
export type Priority = 'Required' | 'General' | 'Preferred'
export function importance(priority: Priority = 'General') {
  return priority === 'Required' ? 3 : priority === 'Preferred' ? 1 : 2
}

export function byPriority(a:{priority:Priority}, b:{priority:Priority}) {
  return importance(b.priority) - importance(a.priority)
}

type Metric = [label: string, value: number, weight: number]
type Detection = {hit: boolean; priority?: Priority}
type MatchInputs = {
  reqSkills: readonly Detection[]
  keywords: readonly Detection[]
  evidence: readonly {score: number; priority?: Priority}[]
  checks: readonly {pass: boolean}[]
}

function weightedMean<T extends {priority?: Priority}>(rows:readonly T[], points:(row:T)=>number) {
  let total = 0, weights = 0
  for (const row of rows) {
    const weight = importance(row.priority)
    total += weight * points(row)
    weights += weight
  }
  return weights ? Math.round(total / weights) : 0
}

function scoreMatch({reqSkills, keywords, evidence, checks}: MatchInputs) {
  const metrics: Metric[] = []
  // Coverage measures mentions. The experience score separately rewards use.
  const hit = (row:Detection) => row.hit ? 100 : 0
  if (reqSkills.length) metrics.push(['Skills', weightedMean(reqSkills, hit), 45])
  if (evidence.length) metrics.push(['Relevant experience', weightedMean(evidence, item => Math.min(100, item.score * 1.35)), 30])
  if (keywords.length) metrics.push(['Keywords', weightedMean(keywords, hit), 15])
  const passed = checks.filter(check => check.pass).length
  metrics.push(['Formatting', checks.length ? Math.round(passed * 100 / checks.length) : 0, 10])

  const total = metrics.reduce((sum, [, value, weight]) => sum + value * weight, 0)
  const weights = metrics.reduce((sum, [, , weight]) => sum + weight, 0)
  return {metrics, score: Math.round(total / weights)}
}

export const resumeWeights = {match:0.7, readiness:0.3}
export function combinedScore(readiness:number, match:number | null) {
  return match === null ? readiness : Math.round(resumeWeights.match * match + resumeWeights.readiness * readiness)
}

function scoreResume(structure: number, impact: number, clarity: number, match: number | null) {
  const metrics: Metric[] = [['Structure', structure, 35], ['Experience', impact, 40], ['Clarity', clarity, 25]]
  const readiness = structure + impact + clarity
  const score = combinedScore(readiness,match)
  return { score, readiness, metrics }
}

export { scoreMatch, scoreResume }
