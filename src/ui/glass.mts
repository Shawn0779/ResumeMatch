// Displace only the background near the rounded rim. The center has a neutral
// normal so type and controls in front of the material are never distorted.
export function rimMap(pixels: Uint8ClampedArray, w:number, h:number, radius:number) {
  const depth = 11
  for (let y=0;y<h;y++) {
    for (let x=0;x<w;x++) {
      const dx = x+.5-w/2, dy = y+.5-h/2
      const nx = Math.max(Math.abs(dx)-w/2+radius,0)*Math.sign(dx)
      const ny = Math.max(Math.abs(dy)-h/2+radius,0)*Math.sign(dy)
      const length = Math.hypot(nx,ny)
      const d = radius-length
      const bend = length && d>=0 && d<depth ? 118*(1-d/depth)**2/length : 0
      const i = 4*(w*y+x)
      pixels[i] = 128-nx*bend
      pixels[i+1] = 128-ny*bend
      pixels[i+3] = 255
    }
  }
}

// Collapse the account row only after deliberate travel. Keep the layout
// height constant so changing direction never moves the content under a finger.
export function toolbarScroll() {
  let anchor = 0
  let compact = false
  return (y:number,show=false)=>{
    if (show || y<=48) {
      compact = false
      anchor = y
    } else if (compact) {
      anchor = Math.max(y,anchor)
      if (anchor-y>=18) { compact = false; anchor = y }
    } else {
      anchor = Math.min(y,anchor)
      if (y>=130 && y-anchor>=38) { compact = true; anchor = y }
    }
    return compact
  }
}

function mobileBar(bar:HTMLElement) {
  const phone = matchMedia('(max-width:795px) and (min-height:591px)')
  const compact = toolbarScroll()
  function update(show=false) {
    const y = Math.max(0,Math.min(window.scrollY,document.documentElement.scrollHeight-window.innerHeight))
    const visibleControl = bar.querySelector('.actions :focus-visible,.brand:focus-visible')
    bar.toggleAttribute('data-compact',compact(y,show || !phone.matches || !!visibleControl))
  }
  let frame = 0
  window.addEventListener('scroll',()=>{
    if (!phone.matches || frame) return
    frame = requestAnimationFrame(()=>{frame = 0;update()})
  },{passive:true})
  phone.addEventListener?.('change',()=>update(true))
  bar.addEventListener('focusin',event=>{
    if (!(event.target as Element).closest('nav')) update(true)
  })
  update()
}

export function glassBar(bar:HTMLElement) {
  if (typeof matchMedia!=='function') return
  mobileBar(bar)
  const image = document.querySelector<SVGFEImageElement>('#rimMap')
  if (!image || typeof ResizeObserver!=='function') return
  const opaque = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const canvas = document.createElement('canvas')
  let frame = 0, shine = 0
  function clearGleam() {
    cancelAnimationFrame(shine)
    shine = 0
    bar.style.removeProperty('--gleam')
  }
  function updateLens() {
    cancelAnimationFrame(frame)
    if (opaque.matches || motion.matches || typeof CSS==='undefined' || !CSS.supports('backdrop-filter','url(#rimLens)')) {
      clearGleam()
      bar.style.removeProperty('--lens')
      return
    }
    frame = requestAnimationFrame(()=>{
      const w = bar.offsetWidth, h = bar.offsetHeight
      if (!w || !h) return
      canvas.width = w
      canvas.height = h
      const context = canvas.getContext('2d')
      if (!context) return
      const pixels = context.createImageData(w,h)
      const radius = Math.min(h/2,parseFloat(getComputedStyle(bar).borderTopLeftRadius))
      rimMap(pixels.data,w,h,radius)
      context.putImageData(pixels,0,0)
      image!.setAttribute('href',canvas.toDataURL())
      bar.style.setProperty('--lens','url(#rimLens)')
    })
  }
  new ResizeObserver(updateLens).observe(bar)
  opaque.addEventListener?.('change',updateLens)
  motion.addEventListener?.('change',updateLens)
  let pointerX = 0
  bar.addEventListener('pointermove',event=>{
    if (motion.matches || opaque.matches || !event.isPrimary) return
    pointerX = event.clientX
    if (!shine) shine = requestAnimationFrame(()=>{
      shine = 0
      bar.style.setProperty('--gleam',pointerX-bar.getBoundingClientRect().left+'px')
    })
  },{passive:true})
  bar.addEventListener('pointerleave',clearGleam)
  bar.addEventListener('pointercancel',clearGleam)
}
