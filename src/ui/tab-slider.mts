// Keep the preview independent of navigation. The normal button action still
// owns routing, unsaved drafts, asynchronous scoring and focus restoration.
type Point = {left:number; width:number}
export function slideAt(tabs: Point[], x: number) {
  const center = (tab:Point)=>tab.left+tab.width/2
  const first = tabs[0]!, last = tabs[tabs.length-1]!
  const right = tabs.findIndex(tab=>center(tab)>=x)
  const b = right < 0 ? last : tabs[right]!
  const a = right <= 0 ? b : tabs[right-1]!
  const fraction = a===b ? 0 : (x-center(a))/(center(b)-center(a))
  const width = a.width+(b.width-a.width)*fraction
  // Unequally sized buttons switch at the gap between their edges.
  const index = right < 0 ? tabs.length-1 : right===0 || x>=(a.left+a.width+b.left)/2 ? right : right-1
  const left = Math.max(first.left,Math.min(x-width/2,last.left+last.width-width))
  return {index,left,width}
}

type Gesture = {id:number; x:number; y:number; grab:number; dragging:boolean}
const current = 'button[aria-current="page"],button[aria-pressed="true"]'
export function tabSlider(track:HTMLElement) {
  let gesture: Gesture | undefined
  let preview: HTMLButtonElement | undefined
  let suppressed: number | undefined
  let selected: HTMLButtonElement | null = null
  let tabs: HTMLButtonElement[] = []
  let boxes: Point[] = []

  function move({left,width}: Point) {
    track.style.setProperty('--slide-x',left+'px')
    track.style.setProperty('--slide-w',width+'px')
  }
  function restore() {
    gesture = undefined
    delete track.dataset.dragging
    if (preview) delete preview.dataset.preview
    preview = undefined
    if (selected) move({left:selected.offsetLeft,width:selected.offsetWidth})
  }
  function sync() {
    const active = track.querySelector<HTMLButtonElement>(current)
    if (!active || !active.offsetWidth) return
    // Leave horizontal scrolling available at extreme text sizes.
    const last = track.querySelector<HTMLButtonElement>('button:last-of-type')
    if (last && last.offsetLeft+last.offsetWidth>track.clientWidth+1) {
      delete track.dataset.slider
      return
    }
    if (active!==selected || !gesture) {
      selected = active
      restore()
      track.dataset.slider = ''
    }
  }
  const observer = typeof ResizeObserver==='function' ? new ResizeObserver(()=>{
    cancel()
    track.dataset.resizing = ''
    sync()
    // Commit the new bounds before re-enabling the normal travel animation.
    void track.offsetWidth
    delete track.dataset.resizing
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
    const bounds = track.getBoundingClientRect()
    if (event.clientY<bounds.top-38 || event.clientY>bounds.bottom+38 ||
        event.clientX<bounds.left-40 || event.clientX>bounds.right+40) {
      restore()
      return
    }
    const x = event.clientX-bounds.left-track.clientLeft+track.scrollLeft
    // Preserve the original grip at lift-off, then center the lens under the finger.
    const result = slideAt(boxes,x-g.grab*Math.max(0,1-dx/52))
    const next = tabs[result.index]!
    if (preview!==next) {
      if (preview) delete preview.dataset.preview
      preview = next
      preview.dataset.preview = ''
    }
    move(result)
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
  track.addEventListener('pointerdown',event=>{
    if (event.button!==0 || !event.isPrimary || gesture) return
    suppressed = undefined
    const target = (event.target as Element).closest('button')
    if (!target || target.disabled || !selected || track.dataset.slider===undefined) return
    tabs = Array.from(track.querySelectorAll<HTMLButtonElement>('button'))
    boxes = tabs.map(button=>({left:button.offsetLeft,width:button.offsetWidth}))
    const rect = target.getBoundingClientRect()
    const grab = target===selected ? event.clientX-rect.left-rect.width/2 : 0
    gesture = {id:event.pointerId,x:event.clientX,y:event.clientY,grab,dragging:false}
    // Capturing on the original button preserves taps and keyboard clicks.
    target.setPointerCapture?.(event.pointerId)
  },options)
  track.addEventListener('pointermove',slide,options)
  track.addEventListener('pointerup',event=>{
    if (event.pointerId!==gesture?.id) return
    slide(event)
    const destination = preview
    restore()
    if (destination && destination!==selected) destination.click()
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
    if (event.altKey || event.ctrlKey || event.metaKey || gesture) return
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
  return {sync,dispose(){observer?.disconnect();events.abort()}}
}
