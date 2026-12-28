// Displace only the background near the rounded rim. The center has a neutral
// normal so type and controls in front of the material are never distorted.
export function rimMap(pixels: Uint8ClampedArray, w:number, h:number, radius:number, depth=11) {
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
  const template = document.querySelector<SVGFilterElement>('#rimLens')
  const root = document.documentElement
  const opaque = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const canvas = document.createElement('canvas')
  const filters = new Map<string,SVGFilterElement>()
  let frame = 0, shine = 0
  let lit: HTMLElement | null = null
  function clearGleam() {
    cancelAnimationFrame(shine)
    shine = 0
    lit?.style.removeProperty('--gleam')
    lit = null
  }

  // Share one displacement texture per silhouette. Never read page pixels or
  // rasterize text. The source graphic for each filter is the live backdrop.
  function lens(name:string,w:number,h:number,r:number,depth:number,scale:number) {
    const context = canvas.getContext('2d')
    if (!template || !context || !w || !h) return
    let filter = filters.get(name)
    if (!filter) {
      filter = name==='lens' ? template : template.cloneNode(true) as SVGFilterElement
      if (filter!==template) {
        filter.id = 'rim-'+name
        template.parentNode!.appendChild(filter)
      }
      filters.set(name,filter)
    }
    canvas.width = w
    canvas.height = h
    const pixels = context.createImageData(w,h)
    rimMap(pixels.data,w,h,r,depth)
    context.putImageData(pixels,0,0)
    filter.querySelector('feImage')!.setAttribute('href',canvas.toDataURL())
    filter.querySelector('feDisplacementMap')!.setAttribute('scale',String(scale))
    root.style.setProperty('--'+name,'url(#'+filter.id+')')
  }
  function resize() {
    cancelAnimationFrame(frame)
    if (opaque.matches || motion.matches) return
    frame = requestAnimationFrame(()=>{
      const h = bar.offsetHeight - (bar.hasAttribute('data-compact') ? 50 : 0)
      lens('lens',bar.offsetWidth,h,Math.min(h/2,parseFloat(getComputedStyle(bar).borderTopLeftRadius)),13,28)
    })
  }
  function update() {
    cancelAnimationFrame(frame)
    if (opaque.matches || motion.matches) {
      clearGleam()
      for (const key of filters.keys()) root.style.removeProperty('--'+key)
      return
    }
    // Relative filter coordinates stretch these maps to fit the painted box.
    lens('orb',44,44,22,8,13)
    lens('pill',144,46,23,8,16)
    lens('strip',640,60,28,10,21)
    lens('pane',440,304,22,12,23)
    lens('sheet-lens',460,550,28,15,30)
    resize()
  }
  const supportsLens = template && typeof ResizeObserver==='function' && typeof CSS!=='undefined' && CSS.supports('backdrop-filter','url(#rimLens)')
  if (supportsLens) {
    new ResizeObserver(resize).observe(bar)
    new MutationObserver(resize).observe(bar,{attributes:true,attributeFilter:['data-compact']})
    update()
  }
  // Delegate highlights so newly opened sheets and React views need no setup.
  const reset = ()=>{
    clearGleam()
    if (supportsLens) update()
  }
  opaque.addEventListener?.('change',reset)
  motion.addEventListener?.('change',reset)
  let pointerX = 0
  function reflect(event:PointerEvent) {
    if (motion.matches || opaque.matches || !event.isPrimary) return
    const next = (event.target as Element).closest<HTMLElement>('.bar,.modeGroup,.profile,.smallMode,.round,.btn,.primary,.soft,.card,.studioTools,.tabs,.toggleGroup,.issueFilters,.privacyList button,.linkDrop,dialog,.sample,.flinks')
    if (lit!==next) { clearGleam(); lit = next }
    if (!lit) return
    pointerX = event.clientX
    if (!shine) shine = requestAnimationFrame(()=>{
      shine = 0
      if (lit) lit.style.setProperty('--gleam',pointerX-lit.getBoundingClientRect().left+'px')
    })
  }
  document.addEventListener('pointermove',reflect,{passive:true})
  document.addEventListener('pointerdown',reflect,{passive:true})
  document.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')clearGleam()})
  document.addEventListener('pointerleave',clearGleam)
  document.addEventListener('pointercancel',clearGleam)
  window.addEventListener('blur',clearGleam)
}
