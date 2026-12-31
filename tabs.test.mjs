import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {readFileSync} from 'node:fs'
import {tabSlider,slideAt} from './src/ui/tab-slider.mts'
import {rimMap,toolbarScroll} from './src/ui/glass.mts'
import {pillMaps} from './src/ui/pill.mts'
import {advance} from './src/physics.mts'

const boxes=[{left:4,width:100},{left:108,width:80},{left:192,width:120}]
test('the sliding selection stays inside unequal tabs and switches in the gap',()=>{
  assert.deepEqual(slideAt(boxes,-12),{index:0,left:4,width:100})
  assert.deepEqual(slideAt(boxes,148),{index:1,left:108,width:80})
  assert.deepEqual(slideAt(boxes,570),{index:2,left:192,width:120})
  assert.equal(slideAt(boxes,105).index,0)
  assert.equal(slideAt(boxes,106).index,1)
  assert.equal(slideAt(boxes,101).width,90)
})

test('the held pill bends opposite edges inward and leaves the center and outside clear',()=>{
  const w=280,h=96,field=new Uint8ClampedArray(w*h*4),light=field.slice()
  pillMaps(field,light,w,h)
  const pixel=(x,y)=>(y*w+x)*4
  const center=pixel(139,47),left=pixel(1,47),right=pixel(278,47)
  assert.equal(field[3],0)
  assert.equal(light[3],0)
  assert.ok(Math.abs(field[center]-128)<=1 && Math.abs(field[center+1]-128)<=1)
  assert.equal(light[center+3],0)
  assert.ok(field[left]>180 && field[right]<75)
  assert.equal(field[left]+field[right],255)
  assert.ok(field[left]>field[pixel(15,47)])
  assert.ok(field[pixel(139,1)+1]>180 && field[pixel(139,94)+1]<75)
  assert.ok(light[pixel(19,10)+3]>light[pixel(260,10)+3]*2)
  assert.equal(light[pixel(19,10)+3],light[pixel(260,85)+3])
})

function fixture(t,pressed=false,spring,setup){
  const dom=new JSDOM('<nav><button>Scan</button><button>Jobs</button><button>Saved</button></nav>')
  const w=dom.window, doc=w.document, track=doc.querySelector('nav')
  const buttons=Array.from(track.children)
  const attr=pressed?'aria-pressed':'aria-current'
  buttons[0].setAttribute(attr,pressed?'true':'page')
  const clicked=[]
  track.getBoundingClientRect=()=>({left:0,right:316,top:0,bottom:50})
  Object.defineProperty(track,'clientWidth',{configurable:true,value:316})
  buttons.forEach((button,i)=>{
    const {left,width}=boxes[i]
    Object.defineProperties(button,{offsetLeft:{value:left},offsetWidth:{value:width}})
    button.getBoundingClientRect=()=>({left,width})
    button.addEventListener('click',()=>clicked.push(i))
  })
  setup?.(w,track)
  const slider=tabSlider(track,spring)
  t.after(()=>{slider.dispose();dom.window.close()})
  function pointer(type,x,y=25,id=1,primary=true){
    const event=new w.MouseEvent('pointer'+type,{bubbles:true,clientX:x,clientY:y})
    Object.assign(event,{pointerId:id,isPrimary:primary,pointerType:'touch'})
    buttons[0].dispatchEvent(event)
  }
  function click(){buttons[0].dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1}))}
  function key(key){doc.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,key}))}
  return {pointer,click,key,buttons,clicked,track,slider,doc}
}

test('dragging moves one lens over live tab content, reuses its maps and removes it on release or reduced motion',t=>{
  let media,encodes=0
  const spring=(x,draw)=>({x,to:x,stop(){},set(v){this.x=v;draw()},
    move(to,response,z,end){this.to=to;this.set(to);end?.()}})
  const {doc,pointer,track,clicked}=fixture(t,false,spring,(w,track)=>{
    track.insertAdjacentHTML('beforebegin','<svg><defs><filter id="rimLens"></filter></defs></svg>')
    Object.defineProperty(track,'clientHeight',{value:46})
    media=new w.EventTarget()
    w.matchMedia=query=>{media.media=query;return media}
    w.CSS={supports:()=>true}
    w.getComputedStyle=()=>({top:'3px',bottom:'3px'})
    w.HTMLCanvasElement.prototype.getContext=()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
    })
    w.HTMLCanvasElement.prototype.toDataURL=()=>{encodes++;return 'data:image/png;base64,AA=='}
  })
  pointer('down',54)
  const filter=doc.querySelector('filter:not(#rimLens)')
  assert.equal(track.style.filter,'url(#'+filter.id+')')
  const displacement=filter.querySelector('feDisplacementMap')
  assert.equal(displacement.getAttribute('in'),'SourceGraphic')
  assert.ok(+displacement.getAttribute('scale')>0)
  const images=filter.querySelectorAll('feImage')
  assert.equal(images.length,2)
  const center=image=>+image.getAttribute('x')+image.getAttribute('width')/2
  assert.equal(center(images[0]),54)
  pointer('move',148)
  for(const image of images){
    assert.equal(center(image),148)
    assert.equal(+image.getAttribute('height'),46)
  }
  pointer('up',148)
  assert.deepEqual(clicked,[1])
  assert.ok(!filter.isConnected)
  assert.equal(track.style.filter,'')
  assert.equal(track.style.getPropertyValue('--lift'),'')
  pointer('down',54)
  assert.equal(track.dataset.refracting,'')
  assert.equal(encodes,2)
  for(const pref of ['reduced-motion','reduced-transparency','contrast','forced-colors']) assert.ok(media.media.includes(pref))
  media.matches=true
  media.dispatchEvent(new doc.defaultView.Event('change'))
  pointer('move',224)
  assert.equal(track.dataset.refracting,undefined)
  assert.equal(doc.querySelectorAll('filter').length,1)
  pointer('up',224)
  assert.deepEqual(clicked,[1,2])
})

test('sliding previews, then dispatches exactly one action and ignores the compatibility click',t=>{
  const {pointer,buttons,clicked,track,click}=fixture(t)
  pointer('down',54)
  pointer('move',148)
  assert.equal(buttons[1].dataset.preview,'')
  assert.equal(buttons[0].getAttribute('aria-current'),'page')
  assert.equal(track.style.getPropertyValue('--slide-w'),'80px')
  pointer('move',240)
  assert.equal(buttons[1].dataset.preview,undefined)
  assert.equal(buttons[2].dataset.preview,'')
  assert.deepEqual(clicked,[])
  pointer('up',251)
  click()
  assert.deepEqual(clicked,[2])
  assert.equal(track.dataset.dragging,undefined)
  assert.equal(buttons[2].dataset.preview,undefined)
  pointer('down',51);pointer('move',54);pointer('up',53);click()
  assert.deepEqual(clicked,[2,0])
})

test('grabbing the rim preserves its shape and releasing picks the tab under the finger',t=>{
  assert.deepEqual(slideAt(boxes,99,45),{index:0,left:4,width:100})
  const {pointer,buttons,clicked,track,click}=fixture(t)
  pointer('down',99)
  assert.equal(track.dataset.grip,'')
  assert.equal(track.style.getPropertyValue('--touch-x'),'95%')
  pointer('move',112)
  assert.equal(buttons[1].dataset.preview,'')
  assert.ok(parseFloat(track.style.getPropertyValue('--slide-x'))<24)
  pointer('up',112);click()
  assert.deepEqual(clicked,[1])
  assert.equal(track.dataset.grip,undefined)
  assert.equal(track.style.getPropertyValue('--touch-x'),'')
})

test('the leading edge stretches in either direction and a canceled drag returns home',t=>{
  const edges=[]
  function spring(x,draw){
    const edge={x,to:x,stop(){this.moving=false},
      set(v){this.stop();this.x=v;draw()},
      move(to,response,z){Object.assign(this,{to,response,z,moving:true})},
      at(time){return advance(this.x,0,this.to,time,this.response,this.z)[0]}
    }
    edges.push(edge)
    return edge
  }
  const {buttons,slider,pointer,track}=fixture(t,false,spring)
  const [left,right]=edges
  pointer('down',54);pointer('move',218);pointer('cancel',218)
  assert.ok(left.moving&&right.moving)
  assert.deepEqual([left.to,right.to],[4,104])
  slider.sync(true)
  assert.equal(track.style.getPropertyValue('--slide-x'),'4px')
  assert.ok(!left.moving&&!right.moving)
  for(const [from,to] of [[0,2],[2,0]]){
    buttons[from].removeAttribute('aria-current')
    buttons[to].setAttribute('aria-current','page')
    slider.sync()
    assert.deepEqual([left.to,right.to],[boxes[to].left,boxes[to].left+boxes[to].width])
    assert.equal(left.response>right.response,from<to)
    const width=right.at(.08)-left.at(.08)
    assert.ok(width>110&&width<140)
    assert.ok(Math.abs(right.at(.5)-left.at(.5)-boxes[to].width)<.1)
    slider.sync(true)
  }
})

test('the phone toolbar ignores small scroll reversals and reveals controls on focus',()=>{
  const compact=toolbarScroll()
  assert.deepEqual([112,138,312,300,293,323,333].map(y=>compact(y)),[false,true,true,true,false,false,true])
  assert.equal(compact(333,true),false)
  assert.equal(compact(336),false)
  assert.equal(compact(430),true)
  assert.equal(compact(0),false)
})

test('reverse direction, ignore extra fingers and handle quick releases on the tool strip',t=>{
  const {pointer,clicked,click}=fixture(t,true)
  pointer('down',54);pointer('move',233);pointer('up',237,25,2,false)
  assert.deepEqual(clicked,[])
  pointer('move',144);pointer('up',149);click()
  pointer('down',54);pointer('up',248);click()
  assert.deepEqual(clicked,[1,2])
})

test('escape, pointer cancellation, vertical swipes and leaving the bar preserve the previous selection',t=>{
  const {pointer,key,click,clicked,track,buttons}=fixture(t)
  for(const cancel of [
    ()=>pointer('cancel',208),
    ()=>key('Escape'),
    ()=>pointer('move',170,101),
    ()=>pointer('move',390),
    ()=>buttons[0].dispatchEvent(Object.assign(new track.ownerDocument.defaultView.Event('lostpointercapture',{bubbles:true}),{pointerId:1}))
  ]){
    pointer('down',54);pointer('move',216);cancel();pointer('up',216);click()
    assert.equal(track.style.getPropertyValue('--slide-x'),'4px')
  }
  pointer('down',54);pointer('move',57,75);pointer('up',61,93);click()
  assert.deepEqual(clicked,[])
})

test('keyboard focus wraps independently of selection and zoomed strips retain scrolling',t=>{
  const {buttons,key,doc,clicked,track,slider}=fixture(t)
  buttons[0].focus();key('ArrowLeft')
  assert.equal(doc.activeElement,buttons[2])
  key('ArrowRight');key('ArrowRight')
  assert.equal(doc.activeElement,buttons[1])
  key('End');key('Home')
  assert.equal(doc.activeElement,buttons[0])
  assert.deepEqual(clicked,[])
  Object.defineProperty(track,'clientWidth',{value:215})
  slider.sync()
  assert.equal(track.dataset.slider,undefined)
})

test('wrapped controls keep native taps and resume sliding when they fit a single row',t=>{
  const {buttons,slider,track,clicked,pointer,doc}=fixture(t,true)
  Object.defineProperty(buttons.at(-1),'offsetTop',{value:44,configurable:true})
  slider.sync(true)
  assert.equal(track.dataset.slider,undefined)
  pointer('down',40);pointer('move',150);pointer('up',150)
  assert.deepEqual(clicked,[])
  buttons[2].click()
  assert.deepEqual(clicked,[2])
  Object.defineProperty(buttons[2],'offsetTop',{value:0})
  slider.sync(true)
  assert.equal(track.dataset.slider,'')
  buttons[0].focus()
  pointer('down',40);pointer('move',150);pointer('up',150)
  assert.deepEqual(clicked,[2,1])
  assert.equal(doc.activeElement,buttons[1])
})

test('the lens refracts the rim inward on both axes and leaves the center neutral',()=>{
  const data=new Uint8ClampedArray(160*64*4)
  rimMap(data,160,64,32)
  const at=(x,y)=>Array.from(data.slice((y*160+x)*4,(y*160+x)*4+4))
  assert.deepEqual(at(80,32),[128,128,0,255])
  assert.ok(at(0,32)[0]>230&&at(159,32)[0]<26)
  assert.ok(at(80,0)[1]>230&&at(80,63)[1]<26)
})

test('appearance drag previews one choice and commits once without replacing native radios',async t=>{
  const dom=new JSDOM('<div class="modeGroup">'+['light','dark','system'].map((value,i)=>
    '<label class="mode"><input name="mode" type="radio" value="'+value+'" '+(i?'':'checked')+'></label>').join('')+'</div>')
  const w=dom.window,doc=w.document,track=doc.querySelector('.modeGroup')
  const radios=[...track.querySelectorAll('input')]
  Object.defineProperty(track,'clientWidth',{value:120})
  track.getBoundingClientRect=()=>({left:0,right:120,top:0,bottom:44})
  radios.forEach(({parentElement:label},i)=>{
    Object.defineProperties(label,{offsetLeft:{value:i*40},offsetWidth:{value:40}})
    label.getBoundingClientRect=()=>({left:i*40,width:40})
  })
  const slider=tabSlider(track)
  t.after(()=>{slider.dispose();w.close()})
  const changes=[]
  track.addEventListener('change',e=>{
    doc.documentElement.dataset.appearance=e.target.value
    changes.push(e.target.value)
  })
  const pointer=(event,x)=>radios[0].dispatchEvent(Object.assign(
    new w.MouseEvent('pointer'+event,{bubbles:true,clientX:x,clientY:22}),{pointerId:1,isPrimary:true}))
  pointer('down',20);pointer('move',102)
  assert.equal(radios[2].parentElement.dataset.preview,'')
  assert.equal(radios[0].checked,true)
  pointer('cancel',102)
  assert.deepEqual(changes,[])
  pointer('down',20);pointer('move',60);pointer('up',60)
  const follow=Object.assign(new w.Event('click',{bubbles:true,cancelable:true}),{detail:1})
  assert.equal(radios[0].dispatchEvent(follow),false)
  assert.equal(radios[1].checked,true)
  await Promise.resolve()
  assert.deepEqual(changes,['dark'])
  assert.equal(doc.activeElement,radios[1])
  assert.equal(track.style.getPropertyValue('--slide-x'),'40px')
  const key=new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})
  assert.equal(radios[1].dispatchEvent(key),true)
  radios[2].checked=true
  doc.documentElement.dataset.appearance='system'
  await Promise.resolve()
  assert.equal(track.style.getPropertyValue('--slide-x'),'80px')
})

test('the built workspace shares rim maps and respects live motion and transparency changes',async t=>{
  const dom=new JSDOM(readFileSync('index.html','utf8'),{
    url:'https://resume.example/',runScripts:'outside-only',pretendToBeVisual:true
  })
  const w=dom.window,doc=w.document,style=doc.documentElement.style
  t.after(()=>w.close())
  const preferences=new Map()
  Object.assign(w,{
    structuredClone,TextEncoder,TextDecoder,Response,AbortSignal,
    matchMedia(query){
      if(!preferences.has(query))preferences.set(query,Object.assign(new w.EventTarget(),{matches:false}))
      return preferences.get(query)
    },
    scrollTo(){},fetch:async()=>Response.json({}),
    ResizeObserver:class {observe(){} disconnect(){}}
  })
  w.CSS={supports:()=>true}
  const bar=doc.querySelector('.bar')
  bar.style.borderTopLeftRadius='30px'
  Object.defineProperties(bar,{offsetWidth:{value:500},offsetHeight:{value:120}})
  const images=[]
  w.HTMLCanvasElement.prototype.getContext=()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    putImageData(image){images.push(image)}
  })
  w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,AAAA'
  for(const script of doc.querySelectorAll('script:not([type])'))w.eval(script.textContent)
  const frame=()=>new Promise(resolve=>w.requestAnimationFrame(resolve))
  await frame()
  assert.equal(images.length,6)
  for(const {data,width,height} of images){
    assert.equal(data[(height/2*width+width/2)*4],128)
    assert.ok(data[height/2*width*4]>220)
    assert.ok(data[(height/2*width+width-1)*4]<36)
  }
  const filters=['lens','orb','pill','strip','pane','sheet-lens']
  function check(active){
    assert.equal(doc.querySelectorAll('filter').length,6)
    for(const key of filters){
      const url=style.getPropertyValue('--'+key)
      if(active)assert.ok(doc.querySelector(url.slice(4,-1)+' feDisplacementMap'))
      else assert.equal(url,'')
    }
  }
  check(true)
  // Moving an unpressed mouse across glass must leave the surface styles alone.
  for(const surface of [bar,doc.querySelector('.card'),doc.querySelector('button.primary')]){
    assert.ok(surface)
    const before=surface.getAttribute('style')
    for(const x of [24,178]){
      const event=new w.MouseEvent('pointermove',{bubbles:true,clientX:x,buttons:0})
      Object.assign(event,{isPrimary:true,pointerType:'mouse',pointerId:1})
      surface.dispatchEvent(event)
      await frame()
      assert.equal(surface.getAttribute('style'),before)
    }
  }
  bar.setAttribute('data-compact','')
  await Promise.resolve()
  await frame()
  assert.equal(images.at(-1).height,70)
  for(const pref of ['reduced-motion','reduced-transparency']){
    const [,media]=[...preferences].find(([q])=>q.includes(pref))
    for(const value of [true,false]){
      media.matches=value
      media.dispatchEvent(new w.Event('change'))
      await frame()
      check(!value)
    }
  }
})

test('each build keeps the full software credits available outside the startup script',()=>{
  const read=file=>readFileSync(file,'utf8')
  const expected=JSON.parse(read('src/vendor.json')).license+'\n\nReact, React DOM and Scheduler\n'+read('node_modules/react/LICENSE')
  for(const path of ['index.html','standalone/ResumeMatch.html']){
    const credits=read(path).match(/id="credits">(.+?)<\/script>/)
    assert.equal(JSON.parse(credits[1]),expected)
  }
})
