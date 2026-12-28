import type {TabSpring} from './tab-slider.mts'

// The two textures describe optics only. The browser supplies the moving
// image (the real strip, including its icons and labels) at composition time.
export function pillMaps(field:Uint8ClampedArray, light:Uint8ClampedArray, w:number, h:number) {
  const radius = Math.min(w,h)/2
  const bevel = radius*.54
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i = 4*(y*w+x)
    const u = x+.5-w/2, v = y+.5-h/2
    const dx = Math.sign(u)*Math.max(0,Math.abs(u)-w/2+radius)
    const dy = Math.sign(v)*Math.max(0,Math.abs(v)-h/2+radius)
    const length = Math.hypot(dx,dy)
    const depth = radius-length
    if (depth<=0) continue
    const nx = dx/(length || 1), ny = dy/(length || 1)
    // Rounded bevel. Refract the incident ray into glass (n = 1.52)
    // and project its tangent onto the icon plane. A shallow crown
    // magnifies the center slightly without bending straight text there.
    const sin = Math.max(0,1-depth/bevel)**1.35
    const cos = Math.sqrt(1-sin*sin)
    const transmitted = sin/1.52
    const normal = Math.sqrt(1-transmitted*transmitted)
    const bend = 109*(sin*normal-cos*transmitted)/(cos*normal+sin*transmitted)
    const crown = 1-sin
    field[i] = 127.5-nx*bend-crown*17*u/w
    field[i+1] = 127.5-ny*bend-crown*19*v/h
    field[i+3] = 255

    // Opposed arcs of light along the lip, a narrow blue inner shadow,
    // then a second, softer reflection just inside the bevel.
    const edge = depth/radius
    const facing = Math.abs(nx*.61+ny*.79)
    const flare = facing**4
    const sheen = (.3+.7*flare)*Math.exp(-((edge/.063)**2)) +
      .42*flare*Math.exp(-(((edge-.16)/.092)**2))
    const shade = .26*(1-flare)*Math.exp(-(((edge-.09)/.09)**2))
    light[i] = sheen>shade ? 245 : 30
    light[i+1] = sheen>shade ? 251 : 64
    light[i+2] = sheen>shade ? 255 : 112
    light[i+3] = 255*Math.max(sheen,shade)*Math.min(1,depth)
  }
}

const textures = new Map<string,string[]>()
function texture(doc:Document,width:number,height:number) {
  // Match the initial aspect ratio at two samples per CSS pixel. Stretch
  // these small maps with the spring instead of encoding images per frame.
  const w = Math.min(768,Math.round(width*2)), h = Math.min(180,Math.round(height*2))
  const key = w+'x'+h
  const cached = textures.get(key)
  if (cached) return cached
  const canvas = doc.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const map = ctx.createImageData(w,h), glow = ctx.createImageData(w,h)
  pillMaps(map.data,glow.data,w,h)
  const pair = [map,glow].map(image=>{
    ctx.putImageData(image,0,0)
    return canvas.toDataURL()
  })
  if (textures.size>=12) textures.delete(textures.keys().next().value!)
  textures.set(key,pair)
  return pair
}

let serial = 0
export function pillOptics(track:HTMLElement, spring?:TabSpring) {
  const doc = track.ownerDocument, view = doc.defaultView!
  const defs = doc.querySelector('#rimLens')?.parentNode
  if (!spring || !defs || !view.matchMedia || !view.CSS?.supports('filter','url(#rimLens)')) return
  const disabled = view.matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)')
  let filter: SVGFilterElement | undefined
  let images: SVGFEImageElement[] = []
  let displacement: SVGFEDisplacementMapElement, gloss: SVGFEFuncAElement
  let left = 0, width = 0, height = 0, top = 0, border = 0, strength = 0, held = false
  let unavailable = false
  const lift = spring(0,()=>{
    strength = Math.max(0,Math.min(1,lift.x))
    if (!filter) return
    displacement.setAttribute('scale',String(Math.min(23,height*.47)*strength))
    gloss.setAttribute('slope',String(strength))
    track.style.setProperty('--lift',String(strength))
    update(true)
  },.001)
  function update(resize=false) {
    const grow = width*.032*strength
    for (const image of images) {
      image.setAttribute('x',String(border+left-grow))
      image.setAttribute('width',String(width+2*grow))
      if (resize) {
        image.setAttribute('y',String(top-height*.075*strength))
        image.setAttribute('height',String(height*(1+.15*strength)))
      }
    }
  }
  function clear() {
    held = false
    filter?.remove()
    filter = undefined
    images = []
    lift.set(0)
    track.style.removeProperty('filter')
    track.style.removeProperty('--lift')
    delete track.dataset.refracting
  }
  function start() {
    if (held || unavailable || disabled.matches || !width) return
    if (!filter) {
      const style = view.getComputedStyle(track,'::before')
      const inset = parseFloat(style.top) || 0
      height = track.clientHeight-inset-(parseFloat(style.bottom) || 0)
      top = track.clientTop+inset
      border = track.clientLeft
      if (height<=0) return
      // Canvas export can be blocked by privacy settings. Keep the
      // CSS highlight and the gesture working in that case.
      let maps
      try { maps = texture(doc,width,height) } catch { unavailable = true; return }
      if (!maps) { unavailable = true; return }
      filter = doc.createElementNS('http://www.w3.org/2000/svg','filter')
      filter.id = 'heldPill'+(++serial)
      filter.setAttribute('filterUnits','userSpaceOnUse')
      filter.setAttribute('color-interpolation-filters','sRGB')
      filter.setAttribute('x','-24')
      filter.setAttribute('y','-24')
      filter.setAttribute('width',String(track.offsetWidth+48))
      filter.setAttribute('height',String(track.offsetHeight+48))
      // Neutral displacement outside the capsule, including the gaps
      // between controls. Highlights are composited after refraction.
      filter.innerHTML = '<feFlood flood-color="#808000" result="flat"/>'+
        '<feImage preserveAspectRatio="none" result="shape"/>'+
        '<feMerge result="surface"><feMergeNode in="flat"/><feMergeNode in="shape"/></feMerge>'+
        '<feDisplacementMap in="SourceGraphic" in2="surface" xChannelSelector="R" yChannelSelector="G" scale="0" result="glass"/>'+
        '<feImage preserveAspectRatio="none" result="light"/>'+
        '<feComponentTransfer in="light"><feFuncA type="linear" slope="0"/></feComponentTransfer>'+
        '<feComposite in2="glass" operator="over"/>'
      images = Array.from(filter.querySelectorAll('feImage'))
      images.forEach((image,i)=>image.setAttribute('href',maps[i]!))
      displacement = filter.querySelector('feDisplacementMap')!
      gloss = filter.querySelector('feFuncA')!
      update(true)
      defs!.appendChild(filter)
      track.dataset.refracting = ''
      track.style.filter = 'url(#'+filter.id+')'
    }
    held = true
    lift.move(1,.19,.85)
  }
  function release() {
    if (!held) return
    held = false
    lift.move(0,.24,1,clear)
  }
  disabled.addEventListener?.('change',clear)
  return {
    start,release,
    position(x:number,w:number){
      if (left===x && width===w) return
      left=x
      width=w
      if(filter) update()
    },
    clear,
    dispose(){disabled.removeEventListener?.('change',clear);clear()}
  }
}
