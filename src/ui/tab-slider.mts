import {pillOptics} from './pill.mts'

// Keep the preview independent of navigation. The normal button action still
// owns routing, unsaved drafts, asynchronous scoring and focus restoration.
type Point = {left:number; width:number}
export function slideAt(tabs: Point[], x: number, grip=0) {
  const center = (tab:Point)=>tab.left+tab.width/2
  const first = tabs[0]!, last = tabs[tabs.length-1]!
  const position = x-grip
  const right = tabs.findIndex(tab=>center(tab)>=position)
  const b = right < 0 ? last : tabs[right]!
  const a = right <= 0 ? b : tabs[right-1]!
  const fraction = a===b ? 0 : (position-center(a))/(center(b)-center(a))
  const width = a.width+(b.width-a.width)*fraction
  // Unequally sized buttons switch at the gap between their edges.
  const index = tabs.findIndex((tab,i)=>i===tabs.length-1 || x<(tab.left+tab.width+tabs[i+1]!.left)/2)
  const left = Math.max(first.left,Math.min(position-width/2,last.left+last.width-width))
  return {index,left,width}
}

type Gesture = {id:number; x:number; y:number; grab:number; dragging:boolean; bounds:DOMRect}
type Edge = {
  x:number; to:number
  stop():void
  set(x:number):void
  move(to:number,response:number,damping:number,end?:()=>void):void
}
export type TabSpring = (start:number,draw:()=>void,eps?:number)=>Edge

// The leading edge gets to a new tab first. Limit the difference on long
// jumps, so crossing the entire bar never stretches the lens over two labels.
function lensResponses(distance:number) {
  const delay = Math.min(.05,6/Math.max(1,Math.abs(distance)))
  return distance>0 ? [.275+delay,.275] as const : [.275,.275+delay] as const
}

function lensMotion(track:HTMLElement, spring?:TabSpring) {
  const optics = pillOptics(track,spring)
  let start:Edge | undefined, end:Edge | undefined
  let settingBoth = false
  function paint(x:number,width:number) {
    optics?.position(x,width)
    track.style.setProperty('--slide-x',x+'px')
    track.style.setProperty('--slide-w',width+'px')
  }
  function frame() {
    if (!settingBoth && start && end) paint(start.x,Math.max(1,end.x-start.x))
  }
  function position({left,width}:Point,immediate=false) {
    if (!spring) { paint(left,width); return }
    const right = left+width
    if (!start || !end) {
      start = spring(left,frame)
      end = spring(right,frame)
      frame()
    } else if (immediate) {
      // The shared spring's set() stops motion but retains the previous target.
      // Record both new targets so a canceled drag can spring back to its origin.
      start.to = left
      end.to = right
      // During a drag, paint both edges together once per pointer event.
      settingBoth = true
      start.set(left)
      settingBoth = false
      end.set(right)
    } else if (left!==start.to || right!==end.to) {
      const [a,b] = lensResponses((left+right-start.x-end.x)/2)
      start.move(left,a,.82)
      end.move(right,b,.82)
    }
  }
  return {position,optics,stop(){start?.stop();end?.stop();optics?.clear()}}
}
const current = 'button[aria-current="page"],button[aria-pressed="true"]'
export function tabSlider(track:HTMLElement, spring?:TabSpring) {
  const lens = lensMotion(track,spring)
  const modes = track.classList.contains('modeGroup')
  const item = modes ? '.mode' : 'button'
  let gesture: Gesture | undefined
  let preview: HTMLElement | undefined
  let suppressed: number | undefined
  let selected: HTMLElement | null = null
  let tabs: HTMLElement[] = []
  let boxes: Point[] = []

  function restore(immediate=false) {
    lens.optics?.release()
    gesture = undefined
    delete track.dataset.dragging
    delete track.dataset.grip
    track.style.removeProperty('--touch-x')
    if (preview) delete preview.dataset.preview
    preview = undefined
    if (selected) lens.position({left:selected.offsetLeft,width:selected.offsetWidth},immediate)
  }
  function sync(immediate=false) {
    const active = modes ? track.querySelector('input:checked')?.parentElement : track.querySelector<HTMLButtonElement>(current)
    if (!active || !active.offsetWidth) return
    // Wrapped grids and overflowing strips retain native tapping and scrolling.
    const last = track.querySelector<HTMLElement>(item+':last-of-type')
    if (last && (last.offsetTop!==track.querySelector<HTMLElement>(item)?.offsetTop ||
        last.offsetLeft+last.offsetWidth>track.clientWidth+1)) {
      lens.stop()
      delete track.dataset.slider
      return
    }
    if (active!==selected || !gesture) {
      selected = active
      restore(immediate)
      track.dataset.slider = ''
    }
  }
  const observer = typeof ResizeObserver==='function' ? new ResizeObserver(()=>{
    cancel()
    lens.optics?.clear()
    sync(true)
  }) : null
  observer?.observe(track)
  sync()

  function slide(event: PointerEvent) {
    const g = gesture
    if (!g || event.pointerId!==g.id) return
    const dx = Math.abs(event.clientX-g.x), dy = Math.abs(event.clientY-g.y)
    if (!g.dragging) {
      if (Math.max(dx,dy)<6) return
      suppressed = g.id
      if (dy>dx) { restore(); return }
      g.dragging = true
      track.dataset.dragging = ''
    }
    const bounds = g.bounds
    if (event.clientY<bounds.top-38 || event.clientY>bounds.bottom+38 ||
        event.clientX<bounds.left-40 || event.clientX>bounds.right+40) {
      restore()
      return
    }
    const x = event.clientX-bounds.left-track.clientLeft+track.scrollLeft
    // Preserve the original grip at lift-off, then center the lens under the finger.
    // Adjust only the painted shape. The release always picks the tab at x.
    const grip = g.grab*Math.max(0,1-dx/Math.max(85,3*Math.abs(g.grab)))
    const result = slideAt(boxes,x,grip)
    track.style.setProperty('--touch-x',Math.min(95,Math.max(5,(x-result.left)*100/result.width))+'%')
    const next = tabs[result.index]!
    if (preview!==next) {
      if (preview) delete preview.dataset.preview
      preview = next
      preview.dataset.preview = ''
    }
    lens.position(result,true)
    lens.optics?.start()
  }
  function cancel() {
    if (gesture) {
      suppressed = gesture.id
      restore()
    }
  }
  const view = track.ownerDocument.defaultView!
  const events = new view.AbortController()
  const options = {signal:events.signal}
  // The header and sheet share one preference, including changes in other tabs.
  const theme = modes ? new view.MutationObserver(()=>sync()) : null
  theme?.observe(track.ownerDocument.documentElement,{attributes:true,attributeFilter:['data-appearance']})
  track.addEventListener('pointerdown',event=>{
    if (event.button!==0 || !event.isPrimary || gesture) return
    suppressed = undefined
    const hit = event.target as HTMLElement
    const target = hit.closest<HTMLElement>(item)
    if (!target || target.matches(':disabled') || !selected || track.dataset.slider===undefined) return
    tabs = Array.from(track.querySelectorAll<HTMLElement>(item))
    boxes = tabs.map(button=>({left:button.offsetLeft,width:button.offsetWidth}))
    const rect = target.getBoundingClientRect()
    const grab = target===selected ? event.clientX-rect.left-rect.width/2 : 0
    gesture = {id:event.pointerId,x:event.clientX,y:event.clientY,grab,dragging:false,bounds:track.getBoundingClientRect()}
    if (target===selected) {
      track.dataset.grip = ''
      lens.optics?.start()
      track.style.setProperty('--touch-x',(event.clientX-rect.left)*100/rect.width+'%')
    }
    // Capturing on the original button preserves taps and keyboard clicks.
    const capture = modes ? hit : target
    capture.setPointerCapture?.(event.pointerId)
  },options)
  track.addEventListener('pointermove',slide,options)
  track.addEventListener('pointerup',event=>{
    if (event.pointerId!==gesture?.id) return
    slide(event)
    const destination = preview
    restore()
    if (destination && destination!==selected) {
      const control = modes ? destination.querySelector('input')! : destination
      control.click()
      // Don't steal focus back from a newly opened page or dialog.
      if (modes || track.contains(track.ownerDocument.activeElement)) control.focus({preventScroll:true})
    }
  },options)
  track.addEventListener('pointercancel',event=>{if(event.pointerId===gesture?.id)cancel()},options)
  track.addEventListener('lostpointercapture',event=>{if(event.pointerId===gesture?.id)cancel()},options)
  track.addEventListener('click',event=>{
    if (event.detail && suppressed!==undefined) {
      suppressed = undefined
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  },{...options,capture:true})
  track.addEventListener('keydown',event=>{
    if (modes || event.altKey || event.ctrlKey || event.metaKey || gesture) return
    const keys = ['ArrowLeft','ArrowRight','Home','End']
    if (!keys.includes(event.key)) return
    const buttons = Array.from(track.querySelectorAll<HTMLButtonElement>('button'))
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    if (index<0) return
    event.preventDefault()
    const count = buttons.length
    const next = [(index+count-1)%count,(index+1)%count,0,count-1][keys.indexOf(event.key)]!
    buttons[next]!.focus()
  },options)
  view.addEventListener('blur',cancel,options)
  view.addEventListener('keydown',event=>{if(event.key==='Escape')cancel()},options)
  return {sync,dispose(){theme?.disconnect();observer?.disconnect();lens.stop();lens.optics?.dispose();events.abort()}}
}
