const {advance, edge, rawEdge, snap} = BrowserApp
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
interface Spring {
  x: number
  v: number
  to: number
  response: number
  z: number
  t: number
  eps: number
  draw(x: number): void
  end: (() => void) | null
  stop(): void
  set(x: number, v?: number): void
  move(to: number, response?: number, z?: number, end?: (() => void) | null): void
}
const animations = new Set<Spring>()
// A slider's two springs share a renderer. Advance both sides before
// painting, so the glass filter and the selection move together once.
const draws = new Map<Spring['draw'], Spring>()
let raf = 0
function tick(t: number): void {
  raf = 0
  for (const obj of animations) {
    let dt = Math.min(.032, Math.max(0, (t - obj.t) / 1000))
    obj.t = t
    let [nx, nv] = advance(obj.x, obj.v, obj.to, dt, obj.response, obj.z)
    // Only throttle the simulated clock. A captured drag always follows its pointer.
    if (obj === sheet && Math.abs(nx - obj.x) > 32) {
      for (let n = 0; n < 4 && Math.abs(nx - obj.x) > 32; n++) {
        dt *= 31 / Math.abs(nx - obj.x)
        ;[nx, nv] = advance(obj.x, obj.v, obj.to, dt, obj.response, obj.z)
      }
    }
    obj.x = nx
    obj.v = nv
    if (reduced.matches || (Math.abs(obj.x - obj.to) < obj.eps && Math.abs(obj.v) < obj.eps * 12)) {
      obj.x = obj.to
      obj.v = 0
      animations.delete(obj)
    }
    draws.set(obj.draw, obj)
  }
  for (const obj of draws.values()) {
    obj.draw(obj.x)
    if (!animations.has(obj)) obj.end?.()
  }
  draws.clear()
  if (animations.size && !raf) raf = requestAnimationFrame(tick)
}
function spring(x: number, draw: (value: number) => void, eps = .1): Spring {
  return {
    x, v: 0, to: x, response: .4, z: 1, t: 0, draw, eps, end: null,
    stop() { animations.delete(this); this.end = null },
    set(nextX: number, nextV = 0) { this.stop(); this.x = nextX; this.v = nextV; this.draw(nextX) },
    move(to: number, response = .4, z = 1, end: (() => void) | null = null) {
      this.to = to; this.response = response; this.z = z; this.end = end
      if (reduced.matches) { this.set(to); end?.(); return }
      this.t = performance.now(); animations.add(this); if (!raf) raf = requestAnimationFrame(tick)
    }
  }
}
reduced.addEventListener?.('change', () => {
  if (reduced.matches) for (const a of [...animations]) { const end = a.end; a.set(a.to); end?.() }
})
const presses = new WeakMap<HTMLElement, Spring>()
let tap: {node: HTMLElement; id: number; x: number; y: number; a: Spring} | null = null
let trigger: Element | null = null
function releasePress(): void {
  if (!tap) return
  tap.node.removeAttribute('data-press')
  tap.a.move(1, .27)
  tap = null
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.isPrimary) return
  const node = (e.target as Element | null)?.closest?.('button,.drop,summary') as (HTMLElement & {disabled?: boolean}) | null
  if (!node || node.disabled || node.closest('[data-slider]')) return
  releasePress()
  if (!dialog.open) trigger = node
  if (!presses.has(node)) presses.set(node, spring(1, v => { node.style.scale = String(v) }, .0004))
  const a = presses.get(node)!
  tap = {node, id: e.pointerId, x: e.clientX, y: e.clientY, a}
  node.dataset.press = 'true'
  if (!reduced.matches) a.move(node.matches('.drop,summary') ? .989 : .966, .15)
}, true)
document.addEventListener('pointermove', e => {
  if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) releasePress()
}, {passive: true, capture: true})
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(t, e => {
    if ((e as PointerEvent).pointerId === tap?.id) releasePress()
  }, true)
}
window.addEventListener('blur', releasePress)
document.addEventListener('keydown', e => {
  if (!dialog.open && ['Enter', ' '].includes(e.key)) trigger = e.target as Element | null
}, true)
interface DragState {
  id: number
  x: number
  y: number
  start: number
  last: number
  time: number
  v: number
  target: number
  active: boolean
}
let drag: DragState | null = null
let D = 1
let anchorX = .5
const sheet = spring(0, y => {
  const p = Math.min(1, Math.max(0, y / D))
  const scale = 1 - .027 * p
  dialog.style.transform = 'translate3d(0,' + y + 'px,0) scale(' + scale + ')'
  dialog.style.opacity = String(1 - .42 * p * p)
  dialog.style.setProperty('--scrim', String(1 - p))
})
function settle(to: number, velocity = sheet.v): void {
  if (to > 0 && accountState.attempt) accountState.attempt.canceled = true
  if (to > 0 && activeGeneration) {
    activeGeneration()
    activeGeneration = null
    const msg = $('#aiMsg')
    if (msg) {
      msg.textContent = 'Request canceled.'
      const payload = $('#aiPayload') as HTMLTextAreaElement | null
      if (payload) payload.readOnly = false
      const picker = $('#aiSection') as HTMLSelectElement | null
      if (picker) picker.disabled = false
      dialog.querySelectorAll<HTMLButtonElement>('.tools button').forEach(b => { b.disabled = false })
    }
  }
  sheet.v = Math.min(2400, Math.max(-2400, velocity))
  const carried = Math.abs(sheet.v) > 300 && sheet.v * (to - sheet.x) > 0
  sheet.move(to, .30, carried ? .8 : 1, () => { if (to > 0 && dialog.open) dialog.close() })
}
function closeSheet(): void {
  if (!dialog.open) return
  drag = null
  settle(D)
}
function positionSheet(): void {
  const width = dialog.offsetWidth
  const left = Math.max(12, Math.min(innerWidth - width - 12, anchorX - width / 2))
  dialog.style.left = innerWidth <= 680 ? '0' : left + 'px'
  dialog.style.transformOrigin = Math.min(width, Math.max(0, anchorX - (innerWidth <= 680 ? 0 : left))) + 'px 0%'
}
function openSheet(switching = false): void {
  const grab = document.createElement('div')
  grab.className = 'grab'
  grab.setAttribute('aria-hidden', 'true')
  grab.innerHTML = '<i></i>'
  dialog.prepend(grab)
  const origin = trigger?.isConnected ? trigger.getBoundingClientRect() : null
  anchorX = origin ? origin.left + origin.width / 2 : innerWidth / 2
  if (!switching) dialog.showModal()
  else dialog.querySelector<HTMLElement>('.round')?.focus({preventScroll: true})
  dialog.scrollTop = 0
  positionSheet()
  D = dialog.offsetHeight + 28
  drag = null
  if (!switching) sheet.set(D)
  if (!switching || sheet.x !== 0) settle(0)
  else { sheet.to = 0; sheet.set(0) }
  grab.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || drag) return
    grab.setPointerCapture(e.pointerId)
    const target = sheet.to
    sheet.stop()
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, start: rawEdge(sheet.x, D), last: sheet.x, time: e.timeStamp, v: 0, target, active: false}
  }
  grab.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    const dy = e.clientY - drag.y
    const dx = e.clientX - drag.x
    if (!drag.active) {
      if (Math.hypot(dy, dx) < 10) return
      if (Math.abs(dx) > Math.abs(dy)) { const dest = drag.target; drag = null; settle(dest); return }
      drag.active = true
      releasePress()
    }
    const y = edge(drag.start + dy, D)
    const dt = e.timeStamp - drag.time
    if (dt >= 1) {
      const v = (y - drag.last) * 1000 / dt
      const alpha = 1 - Math.exp(-dt / 28)
      drag.v = Math.sign(drag.v) !== Math.sign(v) ? v : drag.v + (v - drag.v) * alpha
      drag.time = e.timeStamp
      drag.last = y
    }
    sheet.set(y, drag.v)
  }
  const release = (e: PointerEvent, cancel = false) => {
    if (drag?.id !== e.pointerId) return
    const a = drag
    drag = null
    const v = cancel || !a.active ? 0 : Math.max(-2400, Math.min(a.v, 2400)) * Math.exp(-Math.max(0, e.timeStamp - a.time - 24) / 40)
    const to = cancel ? 0 : a.active ? snap(sheet.x, v, D) : a.target
    settle(to, v)
  }
  grab.onpointerup = e => release(e)
  grab.onpointercancel = grab.onlostpointercapture = e => release(e, true)
}
// Native cancel may become non-cancelable after a second Escape. Handle
// the key itself while inside a menu, including on a rapid return.
dialog.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return
  if (dialog.querySelector('[data-grip],[data-dragging]')) { e.preventDefault(); return }
  const back = dialog.querySelector<HTMLButtonElement>('.sheetBack')
  if (back) {
    e.preventDefault()
    if (!e.repeat) back.click()
  }
})
dialog.addEventListener('cancel', e => {
  e.preventDefault()
  const back = dialog.querySelector<HTMLButtonElement>('.sheetBack')
  if (back) back.click()
  else closeSheet()
})
dialog.addEventListener('click', e => {
  if (e.target !== dialog) return
  const r = dialog.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet()
})
let resizeFrame = 0
window.addEventListener('resize', () => {
  if (resizeFrame) return
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0
    if (dialog.open && !drag) {
      positionSheet()
      D = dialog.offsetHeight + 28
      if (sheet.to > 0) settle(D)
    }
  })
})
// Keep the release distance aligned when validation, feedback or form fields
// change the intrinsic height after the sheet has already opened.
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => {
    if (dialog.open && !drag) {
      positionSheet()
      const distance = dialog.offsetHeight + 28
      if (distance !== D) { D = distance; if (sheet.to > 0) settle(D) }
    }
  }).observe(dialog)
}
