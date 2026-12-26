// Keep this module free of DOM and Node APIs. It also runs inside the scan worker.
type Metric = [label: string, value: number, weight: number]
type Detection = { hit: boolean }
type MatchInputs = {
  reqSkills: readonly Detection[]
  keywords: readonly Detection[]
  evidence: readonly { score: number }[]
  checks: readonly { pass: boolean }[]
}

function scoreMatch({ reqSkills, keywords, evidence, checks }: MatchInputs) {
  const metrics: Metric[] = []
  // Missing categories have no weight. An assessed category with zero hits still counts.
  function coverage(label: string, items: readonly Detection[], weight: number) {
    if (!items.length) return
    const hits = items.filter(item => item.hit).length
    metrics.push([label, Math.round(hits * 100 / items.length), weight])
  }

  coverage('Skills', reqSkills, 45)
  const relevance = evidence.reduce((sum, item) => sum + Math.min(100, item.score * 1.35), 0)
  metrics.push(['Relevant experience', evidence.length ? Math.round(relevance / evidence.length) : 0, 30])
  coverage('Keywords', keywords, 15)
  const passed = checks.filter(check => check.pass).length
  metrics.push(['Formatting', checks.length ? Math.round(passed * 100 / checks.length) : 0, 10])

  const total = metrics.reduce((sum, [, value, weight]) => sum + value * weight, 0)
  const weights = metrics.reduce((sum, [, , weight]) => sum + weight, 0)
  return { metrics, score: Math.round(total / weights) }
}

function scoreResume(structure: number, impact: number, clarity: number, match: number | null) {
  const metrics: Metric[] = [['Structure', structure, 35], ['Experience', impact, 40], ['Clarity', clarity, 25]]
  const readiness = structure + impact + clarity
  const score = match === null ? readiness : Math.round(0.7 * match + 0.3 * readiness)
  return { score, readiness, metrics }
}

export { scoreMatch, scoreResume }
