import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {readFileSync} from 'node:fs'
import {tabSlider,slideAt} from './src/ui/tab-slider.mts'
import {rimMap,toolbarScroll} from './src/ui/glass.mts'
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

function fixture(t,pressed=false,spring){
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

test('the lens refracts the rim inward on both axes and leaves the center neutral',()=>{
  const data=new Uint8ClampedArray(160*64*4)
  rimMap(data,160,64,32)
  const at=(x,y)=>Array.from(data.slice((y*160+x)*4,(y*160+x)*4+4))
  assert.deepEqual(at(80,32),[128,128,0,255])
  assert.ok(at(0,32)[0]>230&&at(159,32)[0]<26)
  assert.ok(at(80,0)[1]>230&&at(80,63)[1]<26)
})

test('each build keeps the full software credits available outside the startup script',()=>{
  const read=file=>readFileSync(file,'utf8')
  const expected=JSON.parse(read('src/vendor.json')).license+'\n\nReact, React DOM and Scheduler\n'+read('node_modules/react/LICENSE')
  for(const path of ['index.html','standalone/ResumeMatch.html']){
    const credits=read(path).match(/id="credits">(.+?)<\/script>/)
    assert.equal(JSON.parse(credits[1]),expected)
  }
})
