// Analytic damped oscillator. Units are CSS pixels and seconds.
export function advance(x: number, v: number, target: number, dt: number, response = .4, z = 1):
  [position: number, velocity: number] {
  const w = 2 * Math.PI / response
  const u = x - target
  const e = Math.exp(-z * w * dt)
  if (z === 1) {
    const b = v + w * u
    return [target + (u + b * dt) * e, (v - w * b * dt) * e]
  }
  const f = w * Math.sqrt(1 - z * z)
  const a = Math.cos(f * dt)
  const b = Math.sin(f * dt)
  return [target + e * (u * a + (v + z * w * u) * b / f), e * (v * a - (z * w * v + w * w * u) * b / f)]
}

export function edge(x: number, distance: number) {
  const delta = x < 0 ? x : x > distance ? x - distance : 0
  return delta ? (x < 0 ? 0 : distance) + delta / (1 + Math.abs(delta) / 58) : x
}

export function rawEdge(x: number, distance: number) {
  const d = x < 0 ? x : x > distance ? x - distance : 0
  return d ? (x < 0 ? 0 : distance) + d / Math.max(.005, 1 - Math.abs(d) / 58) : x
}

export function snap(x: number, v: number, distance: number) {
  return x + v * .19 > distance / 2 ? distance : 0
}
