import {appCode} from './scripts/app-code.mjs'
import {test} from 'node:test'
import {JSDOM} from 'jsdom'
import {resolveObjectURL} from 'node:buffer'
import {docx,unzipWord} from './src/word.mts'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync,deflateRawSync} from 'node:zlib'
import {advance,snap,edge,rawEdge} from './src/physics.mts'
import {found,scan,tailored,jobMeta,rewriteLine,recommendations} from './src/engine.mts'
import worker from './worker/index.js'
const read=f=>readFileSync(f,'utf8')
const html=read('standalone/ResumeMatch.html')
const dom = new JSDOM(html)
const src=dom.window.document.querySelector('script:not([id])').textContent
const [r,j]=['demoResume','demoJob'].map(k=>read('src/main.ts').split(new RegExp('(?:const |,)'+k+'\\s*=\\s*`'))[1].split('`')[0])
const report=scan(r,j)
const productionCode=appCode().replace(/<\/script/gi,'<\\/script')
assert.ok(src.includes(productionCode))
let fixtureCode
function runInFixture(reduce=true,localPython=false,clipboard=undefined){
 const location=localPython?{protocol:'http:',hostname:'127.0.0.1'}:{protocol:'file:'}
 let callback,time=0;const next=dt=>{time+=dt;const f=callback;callback=null;f?.(time)}
 const events={},nodes=new Map,styles={setProperty(){}},data=new Map
 // Use a real DOM subtree for the React root and its event handlers.
 const root=dom.window.document.createElement('main')
 nodes.set('#root',root)
 nodes.set('#nav',dom.window.document.createElement('nav'))
 nodes.set('#dialogBody',dom.window.document.createElement('div'))
 const downloads=[]
 const document={body:dom.window.document.body,oninput:null,documentElement:{dataset:{appearance:"system",theme:"light"}},
 querySelector(sel){
 if(sel==='[data-act="analyze"]'||sel==='#job'||sel==='#resume'||sel==='#file')return root.querySelector(sel)
 if(sel==='#helpCopy'||sel==='#scoreCopy')return dom.window.document.querySelector(sel)
 if(sel==='#versionName')return nodes.get('#dialogBody').querySelector(sel)
 if(sel==='#posting')return nodes.get('#dialogBody').querySelector(sel)||root.querySelector(sel)
 if(sel==='#draft')return root.querySelector(sel)
 if(sel.startsWith('meta[name="resumematch-local"]'))return localPython?{}:null
 if((sel==='#rc'||sel==='#resume')&&!nodes.get('#root')?.innerHTML.includes('id="resume"'))return null;if(!nodes.has(sel))nodes.set(sel,{querySelector(){return null},closest(){return this},dataset:{},style:styles,classList:{add(){},remove(){},toggle(){},contains(){return false}},focus(){},select(){},value:"",setPointerCapture(id){this.captured=id},prepend(el){this.grab=el},setAttribute(){},open:false,showModal(){this.open=true},close(){this.open=false},addEventListener(){},getBoundingClientRect(){return{left:0,width:340}},offsetHeight:500,offsetWidth:500,offsetLeft:10,innerHTML:'',textContent:''});return nodes.get(sel)},
 createElement(name){
  if(name!=='a')return this.querySelector(name)
  const anchor=dom.window.document.createElement('a')
  anchor.click=()=>{
   assert.ok(anchor.isConnected)
   const blob=resolveObjectURL(anchor.href)
   downloads.push(new File([blob],anchor.download,{type:blob.type}))
   URL.revokeObjectURL(anchor.href)
  }
  return anchor
 },querySelectorAll(){return []},addEventListener(name,handler){events[name]=handler}
 }
 const window={document,location,scrollTo(){},addEventListener(name,handler){events['window-'+name]=handler}}
 const storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k)}
 const inject=';globalThis.__rmtest={s,main,dialog,changeFollowUp,go,sample,accountState,startWorkspace,showAccount,profilePanel,leaveWorkspace,refreshWorkspace,logoutAccount,queueWorkspace,previewBackup,saveRestoredRecords,validFirebaseConfig,appearanceDialog,savePosting,chooseTab,action,draft,entry,readData,storeData,restore,sheet,closeSheet,settle,parseFile:file=>Documents.parseFile(file),about,polishText,draftSections,prepared};'
 const code=fixtureCode??=src.replace(productionCode,()=>appCode(inject))
 Function('DOMParser','navigator','document','window','location','matchMedia','innerWidth','localStorage','setTimeout','clearTimeout','requestAnimationFrame','performance',code)(dom.window.DOMParser,{clipboard},document,window,location,()=>({matches:reduce,addEventListener(){}}),1100,storage,()=>{},()=>{},f=>{callback=f;return 1},{now:()=>time})
 const result=globalThis.__rmtest;result.downloads=downloads;result.storage=data;result.nodes=nodes;result.events=events;result.frame=next;delete globalThis.__rmtest
 return result
}
function submitVersion(ui,name){
 const form=ui.nodes.get('#dialogBody').querySelector('form#saveVer')
 form.querySelector('#versionName').value=name
 form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))
}
test('standalone bundle boots, loads the sample and renders each report panel',()=>{
 assert.equal(dom.window.document.querySelectorAll('script:not([type="application/json"])').length,2)
 const ui=runInFixture();assert.match(ui.main.innerHTML,/Browse files/)
 ui.sample();assert.match(ui.main.innerHTML,/Match Studio<small>Sample/);assert.equal(ui.s.tool,'match');assert.match(ui.main.innerHTML,/Northstar/)
 for (let tab=0;tab<4;tab++){ui.chooseTab(tab);assert.ok(ui.main.querySelector('#tabContent').innerHTML.length>100)}
 assert.match(ui.main.querySelector('#tabContent').innerHTML,/SQL/)
 ui.about('help');assert.match(ui.dialog.innerHTML,/All tools are free forever/);assert.ok(ui.dialog.open)
})

test('both builds give every user the same tools without pricing or payment routes',async()=>{
 const hosted=await worker.fetch(new Request('https://resume.example/'))
 assert.equal(hosted.status,200)
 const page=await hosted.text()
 assert.match(page,/HOSTED=true/)
 for(const build of [html,page]){
  const forbidden=/Go Pro|Pro preview|ResumeMatch Pro|\$9\.99|Plans and access|Choose your plan|subscription|billing|\bStripe\b|stripe_|s\.access\.pro\b|data-act="(?:plans|portal|checkout)"|id="pro"/i
  assert.equal(build.match(forbidden)?.[0],undefined)
  assert.ok(build.includes('Free forever'))
 }
 for(const signed of [false,true]){
  const ui=runInFixture()
  ui.s.access={signed,cloud:false,email:signed?'user@example.org':''}
  ui.sample()
  ui.chooseTab(3)
  assert.equal(ui.main.querySelector('#tabContent').innerHTML.split('class="checkRow"').length-1,recommendations(ui.s.report).length)
  for(const tool of ['rewrite','letter','interview','improve']){
   await ui.action('tool',tool)
   assert.equal(ui.s.page,'studio')
   assert.ok(ui.draft().text.trim())
   assert.ok(ui.main.innerHTML.includes('data-act="download"'))
  }
  await ui.action('save')
  submitVersion(ui,'My first scan')
  ui.go('history')
  assert.match(ui.main.innerHTML,/My first scan/)
  ui.go('jobs')
  assert.ok(ui.savePosting('https://example.org/jobs/technical-writer'))
  assert.equal(ui.s.jobs.length,1)
  assert.equal(ui.dialog.open,false)
 }
})
test('local polishing works without a model, preserves claims and waits for confirmation',async()=>{
 const ui=runInFixture()
 ui.sample();await ui.action('tool','rewrite')
 const original="Jane Doe\nname@example.com\n\n• Created  12 reports on a monthly basis in order to help 5 teams."
 const after="Jane Doe\nname@example.com\n\n• Created 12 reports monthly to help 5 teams."
 ui.s.drafts.rewrite={text:original,source:'Edited draft'}
 assert.equal(ui.polishText(original),after)
 assert.equal(ui.polishText(after),after)
 await ui.action('polish')
 assert.equal(ui.draft().text,original)
 assert.ok(ui.dialog.innerHTML.includes(after))
 const field=ui.nodes.get('#polishedDraft'),apply=ui.nodes.get('#applyPolish')
 field.value=after;field.oninput()
 assert.equal(apply.disabled,false)
 apply.onclick()
 assert.equal(ui.draft().text,after)
 assert.equal(ui.s.r,r)
 assert.equal(ui.dialog.open,false)
})
test('all four editors and the single-link entry render, local versions restore',()=>{
 const ui=runInFixture()
 ui.sample()
 for(const t of ['rewrite','letter','interview','improve']){ui.s.tool=t;ui.go('studio');assert.ok(ui.draft().text.length>100)}
 const record={id:'test',r:ui.s.r,j:ui.s.j,name:'Test role',score:72,details:{...ui.s.details},drafts:{...ui.s.drafts},date:'2026-11-14'}
 ui.storeData('ver',[record]);ui.s.ver=[];ui.readData();ui.go('history');assert.match(ui.main.innerHTML,/Test role/)
 ui.s.r='';ui.s.j='';ui.restore('test');assert.equal(ui.s.report.score,report.score);assert.equal(ui.s.details.company,'Northstar')
 ui.entry('',true);assert.match(ui.nodes.get('#dialogBody').textContent,/Northstar/)
 ui.storeData('jobs',[{...record,company:'New & Co',title:'Product Designer',stage:'Applied',notes:'<script>alert(1)</script>'}]);ui.go('jobs')
 assert.match(ui.main.innerHTML,/New &amp; Co/);assert.ok(!ui.main.innerHTML.includes('<script>'))
 ui.s.filter='Interview';ui.go('jobs');assert.match(ui.main.innerHTML,/No matching jobs/)
})
test('local matching recognizes related experience and missing skills, never partial programming language names',()=>{
 assert.ok(found('JavaScript and PostgreSQL').every(q=>!['Java','SQL','C'].includes(q.label)))
 assert.equal(found('without SQL experience').length,0)
 assert.deepEqual(found('C++, C# and .NET skills').map(k=>k.label),['C++','C#','.NET'])
 const match=scan('Trained new team members and resolved complaints for shoppers.','We need mentoring, customer service and JavaScript skills.')
 assert.equal(match.reqSkills.find(i=>i.label==='Training').hit,true)
 assert.equal(match.reqSkills.find(i=>i.label==='JavaScript').hit,false)
 assert.ok(report.reqSkills.find(v=>v.label==='A/B testing'&&!v.hit))
 assert.ok(!report.keywords.some(k=>k.label==='northstar'))
 assert.deepEqual(jobMeta(j),{title:'Product Designer',company:'Northstar'})
})
test('scores rank relevant text higher and stay bounded even without recognized phrases',()=>{
 assert.ok(report.score>scan('Unrelated text. Wrote travel guides for local communities in Europe.',j).score)
 for(const q of [j,'Unusual field for historical research on medieval poetry.','A'.repeat(3500),'www.example.com\nhelp@company.test']){const t=scan(r,q);assert.ok(t.score>=0&&t.score<=100)}
})
test('rewriting preserves metrics, cover letter and practice prompts are tailored',()=>{
 const drafts=tailored(report,r,j,{...report.metadata,name:'Jordan Lee',detail:'Your focus on shopping impressed me.'})
 assert.ok(drafts.rewrite.includes('24%')&&drafts.rewrite.includes('Created wireframes')&&drafts.rewrite.includes('Jordan Lee'))
 assert.ok(!drafts.rewrite.includes('SQL'))
 assert.ok(drafts.letter.includes('Northstar')&&drafts.letter.includes('Jordan Lee'))
 assert.ok(drafts.interview.includes('Product Designer'));assert.match(drafts.improve,/A\/B testing/)
 assert.equal(rewriteLine('Responsible for managing a team of 5.'),'Managed a team of 5.')
})
test('sheet spring can reverse velocity, has no overshoot at rest and behaves the same at 60 and 120 Hz',()=>{
 const step=dt=>{let x=440,v=0;for(let k=0;k<Math.round(.3/dt);k++){[x,v]=advance(x,v,0,dt,.3);assert.ok(x>=0)}return x}
 assert.ok(Math.abs(step(1/60)-step(1/120))<.001)
 assert.ok(step(1/60)<7)
 const [x,v]=advance(240,-500,480,.0001,.3,.8);assert.ok(v<0&&x<240)
 const [back,speed]=advance(x,v,0,.01,.3,.8);assert.ok(back<x&&speed<0)
})
test('projection, elastic overscroll and grab offset are reversible',()=>{
 assert.equal(snap(120,900,500),500);assert.equal(snap(320,-500,500),0);assert.equal(snap(201,0,500),0)
 for(const x of [-200,-3,100,505,750])assert.ok(Math.abs(rawEdge(edge(x,500),500)-x)<1e-6)
 assert.ok(edge(-200,500)>-58&&edge(900,500)<558)
})
test('DOCX export is readable and escaped, TXT and compressed DOCX import work',async()=>{
 const ui=runInFixture()
 const b=docx('A & B\nAnalyst <2026> · café')
 const xml=await unzipWord(b)
 assert.ok(xml.includes('A &amp; B')&&xml.includes('&lt;2026&gt;')&&xml.includes('café'))
 assert.equal(await ui.parseFile({name:'cv.TXT',text:async()=>r}),r)
 const c=deflateRawSync(xml),name=Buffer.from('word/document.xml')
 const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22)
 local.writeUInt32LE(0x04034b50);local.writeUInt16LE(name.length,26)
 central.writeUInt32LE(0x02014b50);central.writeUInt16LE(8,10);central.writeUInt32LE(c.length,20);central.writeUInt32LE(Buffer.byteLength(xml),24);central.writeUInt16LE(name.length,28)
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(30+name.length+c.length,16)
 const compressed=new Uint8Array(Buffer.concat([local,name,c,central,name,end]))
 assert.equal(await unzipWord(compressed),xml)
 assert.equal(await ui.parseFile(new File([compressed],'resume.DOCX')),'A & B\nAnalyst <2026> · café')
 for(const size of [Buffer.byteLength(xml)-1,Buffer.byteLength(xml)+1,12_000_001]){
  central.writeUInt32LE(size,24)
  const damaged=new File([local,name,c,central,name,end],'damaged.docx')
  await assert.rejects(ui.parseFile(damaged),/Could not read this DOCX file/)
 }
 await assert.rejects(unzipWord(new Uint8Array(4)))
 await assert.rejects(ui.parseFile({name:'bad.exe',arrayBuffer:async()=>b.buffer}))
})
test('both embedded PDF.js modules decompress and contain the expected APIs',()=>{
 const modules=JSON.parse(dom.window.document.getElementById('pdfModules').textContent)
 assert.deepEqual(modules,JSON.parse(read('src/vendor.json')).pdf)
 assert.ok(!src.includes(modules[0]))
 const data=modules.map(b=>gunzipSync(Buffer.from(b,'base64')).toString())
 assert.ok(data[0].includes('getDocument'));assert.ok(data[1].includes('WorkerMessageHandler'))
})
test('drag stays 1:1, a captured sheet can reverse in flight and pointer cancellation restores it',()=>{
 const ui=runInFixture(false),frames=n=>{for(let i=0;i<n;i++)ui.frame(16)}
 ui.about('help');frames(40);assert.equal(ui.sheet.x,0)
 ui.closeSheet();frames(6)
 const g=ui.dialog.grab,pass=(y,t)=>({isPrimary:true,button:0,pointerId:3,clientX:72,clientY:y,timeStamp:t})
 const y=ui.sheet.x;assert.ok(y>60&&y<490)
 g.onpointerdown(pass(300,0));assert.equal(g.captured,3)
 frames(4);assert.equal(ui.sheet.x,y)
 g.onpointermove(pass(295,8));assert.equal(ui.sheet.x,y)
 g.onpointermove(pass(270,24));assert.equal(ui.sheet.x,y-30)
 g.onpointerup(pass(270,25));assert.ok(ui.sheet.v<0)
 frames(45);assert.equal(ui.sheet.x,0);assert.ok(ui.dialog.open)
 g.onpointerdown(pass(200,60));g.onpointermove(pass(400,80));g.onpointercancel(pass(400,82));frames(45)
 assert.equal(ui.sheet.x,0);assert.ok(ui.dialog.open)
 g.onpointerdown(pass(200,100));g.onpointermove(pass(290,140));g.onpointerup(pass(290,150));frames(60)
 assert.ok(!ui.dialog.open)
})
test('reduced motion settles on the very same call',()=>{
 const ui=runInFixture();ui.about('help');assert.equal(ui.sheet.x,0);assert.ok(ui.dialog.open)
 ui.closeSheet();assert.ok(!ui.dialog.open)
})

import {postingURL,postingInfo,postingKey,linkFromText,transferLink} from './src/job-links.mts'
test('Light, Dark and System choices have distinct icons, accessible names and a compact layout',()=>{
 const ui=runInFixture()
 const header=ui.nodes.get('#appearance').innerHTML
 assert.match(header,/role="radiogroup"/)
 for(const label of ['Light','Dark','System'])assert.ok(header.includes('aria-label="'+label+'"'))
 assert.match(header,/value="system" checked/)
 const vendor=JSON.parse(read('src/vendor.json'))
 // Compare strokes, including absolute subpaths shared by one SVG path in the build.
 const paths=svg=>svg.replace(/<path d="([^"]+)"\/>/g,(_,d)=>d.split(/(?=M)/).map(p=>'<path d="'+p+'"/>').join(''))
 for(const icon of ['sun','moon','monitor'])assert.ok(paths(header).includes(paths(vendor.icons[icon])))
 ui.appearanceDialog()
 assert.ok(ui.dialog.innerHTML.includes('fullModes'))
 assert.match(ui.dialog.innerHTML,/Following this device’s light appearance/)
})
test('appearance starts from the device setting, respects manual overrides, remembers changes and tolerates denied storage',()=>{
 const boot=html.split('<script id="theme-init">')[1].split('</script>')[0]
 assert.ok(html.indexOf('id="theme-init"')<html.indexOf('<style>'))
 const start=(saved,noStore=false)=>{
  const listeners={},dataset={},scheme={},radios=['light','dark','system'].map(value=>({value,matches:()=>true}))
  const on=(type,fn)=>listeners[type]=fn
  const media={matches:true,addEventListener:on}
  const window={addEventListener:on,matchMedia:q=>{assert.equal(q,'(prefers-color-scheme: dark)');return media}}
  const document={documentElement:{dataset},querySelector:q=>q==='meta[name="color-scheme"]'?scheme:null,addEventListener:(type,fn)=>on('document-'+type,fn),querySelectorAll:q=>q.startsWith('input')?radios:[]}
  const storage={getItem:()=>{if(noStore)throw Error('denied');return saved},setItem:(k,v)=>{if(noStore)throw Error('denied');saved=v}}
  Function('window','document','localStorage',boot)(window,document,storage)
  return {dataset,radios,scheme,get:()=>saved,pick:i=>listeners['document-change']({target:radios[i]}),os:dark=>{media.matches=dark;listeners.change()}}
 }
 const ui=start(null);assert.deepEqual(ui.dataset,{appearance:'system',theme:'dark'})
 ui.os(false);assert.equal(ui.dataset.theme,'light')
 ui.pick(1);ui.os(false);assert.equal(ui.dataset.theme,'dark');assert.equal(ui.get(),'dark')
 ui.pick(0);ui.os(true);assert.equal(ui.dataset.theme,'light');assert.equal(ui.scheme.content,'light');assert.equal(start(ui.get()).dataset.theme,'light')
 ui.pick(2);assert.equal(ui.dataset.theme,'dark');assert.equal(ui.scheme.content,'dark');assert.ok(ui.radios[2].checked)
 ui.os(false);assert.equal(ui.dataset.theme,'light')
 const blocked=start(null,true);blocked.pick(0);assert.equal(blocked.dataset.theme,'light')
 assert.equal(start('bad').dataset.appearance,'system')
})
test('a dark viewer behind the file cannot show through the workspace in Light mode',async()=>{
 const css=html.split('<style>')[1].split('</style>')[0].replace(/\/\*[\s\S]*?\*\//g,'')
 // Root- or body-only backgrounds can be replaced by a file preview container.
 const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([,list,props])=>[list.split(',').map(x=>x.trim().replace(/\s*>\s*/g,' > ')),props])
 for(const layer of ['#shell','#shell > #root','#shell .page','#shell > footer']){
  const matching=rules.filter(([selectors])=>selectors.includes(layer)).map(([,decl])=>decl).join(';')
  assert.match(matching,/background-color:\s*var\(--rm-canvas\)/,layer+' needs its own opaque background')
  assert.match(matching,/color:\s*var\(--ink\)/)
  assert.match(matching,/color-scheme:\s*var\(--rm-scheme\)/)
 }
 assert.doesNotMatch(css,/var\(--bg\)/)
 assert.match(css,/--rm-scheme:only light;/)
 assert.match(css,/--rm-scheme:only dark;/)
 assert.match(css,/\.home\{background-image:linear-gradient/)
 assert.match(html,/<div id="shell">[\s\S]*?<main id="root" tabindex="-1">[\s\S]*?<\/main>\s*<footer>/)
 const ui=runInFixture()
 for(const page of ['history','jobs']){
  ui.go(page)
  assert.match(ui.main.innerHTML,/^<div class="page[^"]*"><div class="pageTop row"><div><h1>/)
  if(page==='history')assert.match(ui.main.innerHTML,/Resume versions<\/h1><p>Saved resumes/)
 }
 ui.go('studio');assert.equal(ui.main.className,'home')
 ui.go('scan');assert.equal(ui.main.className,'home')
 ui.sample();assert.match(ui.main.innerHTML,/^<div class="page studioPage report">/)
 await ui.action('tool','rewrite');assert.match(ui.main.innerHTML,/^<div class="page studioPage reviewPage">\s*<div class="pageTop row">/)
})
test('text contrast in both color schemes, including placeholder, active control, badge and error states',()=>{
 const raw=read('src/palette.css'),css=html.split('<style>')[1].split('</style>')[0]
 const palettes=Array.from(raw.matchAll(/:root[^{]*\{([^}]+)\}/g),m=>Object.fromEntries([...m[1].matchAll(/--([\w-]+):([^;]+);/g)].map(x=>[x[1],x[2]])))
 assert.equal(palettes.length,2)
 function rgb(hex){assert.match(hex,/^#[\da-f]{6}$/i);return [1,3,5].map(v=>parseInt(hex.slice(v,v+2),16))}
 function l(channels){const [r,g,b]=channels.map(u=>u/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
 const ratio=(f,b)=>{const a=l(f),z=l(b);return (Math.max(a,z)+.05)/(Math.min(a,z)+.05)}
 const groups=[
 ['ink','surface rm-canvas inset tint field drop headTop headEnd raised'],
 ['secondary','rm-canvas surface field inset tint raised headTop headEnd'],
 ['muted','surface rm-canvas field tint drop inset headEnd'],
 ['placeholder','surface field inset tint'],
 ['blue','surface raised inset tint drop rm-canvas hover field'],
 ['bad','surface badBG rm-canvas field'],['good','goodBG rm-canvas surface'],['warn','warnBG inset'],['info','infoBG'],
 ['purple','violetTile'],['btnText','primaryFrom primaryTo primaryHover'],
 ['toastColor','toastBG'],['highlight','selection'],['titleA','headTop'],['titleB','headTop'],['titleC','headTop']
 ]
 for(const [index,set] of palettes.entries()){
 const results=[]
 const check=(fg,bg,back=rgb(set[bg]))=>{const c=ratio(rgb(set[fg]),back);results.push(c);assert.ok(c>=4.5,[index,fg,bg,c.toFixed(3)].join(' '))}
 for(const [fg,backgrounds] of groups)for(const bg of backgrounds.split(' '))check(fg,bg)
 for(const k of ['ink','secondary']){
   const c=ratio(rgb(set[k]),rgb(set['rm-canvas']))
   assert.ok(c>=7,k+' must be readable on the workspace canvas')
   console.log(index?'Dark':'Light',k,'on page',c.toFixed(2))
 }
 for(const [k,colors] of [['head',['ink','handle']],['sheet',['secondary','ink','bad','muted','blue']]]){
 const [r,g,b,a]=set[k].match(/[\d.]+/g).map(Number)
 for(const behind of [0,255])for(const fg of colors)check(fg,k,[r,g,b].map(c=>a*c+behind*(1-a)))
 }
 console.log(index?'Dark':'Light',results.length,'foreground/background pairs, minimum ratio',Math.min(...results).toFixed(2))
 for(const [,token]of css.matchAll(/var\(--([\w-]+)/g))assert.ok(token in set||['pct','dim','blur','bar-inset','bar-height','lens','slide-x','slide-w','touch-x','lift','orb','pill','strip','pane','sheet-lens','auth-gap','scrim'].includes(token),'Missing '+token)
 }
 assert.doesNotMatch(css,/background(?:-color)?:var\(--btnText\)/)
 assert.match(css,/\.input,select\{[^}]*background-color:var\(--field\)/)
})
test('posting links extract roles and employers from URLs or dropped link titles without fetching pages',()=>{
 const cases=[
 ['www.linkedin.com/jobs/view/senior-software-engineer-at-acme-12345678?trk=feed','Senior Software Engineer','Acme'],
 ['https://jobs.apple.com/en-us/details/200123456/software-engineer-ios','Software Engineer iOS','Apple'],
 ['https://brand.wd5.myworkdayjobs.com/en-US/Careers/job/Chicago/UX-Designer_JR-88877','UX Designer','Brand'],
 ['https://jobs.smartrecruiters.com/Acme/873657123456-data-scientist','Data Scientist','Acme'],
 ['https://careers.acme.org/jobs/product-designer/56783','Product Designer','Acme'],
 ['https://jobs.example.com/search?jobTitle=Product+Manager&company=Acme','Product Manager','Acme']
 ]
 for(const [url,title,company]of cases){
 const info=postingInfo(url)
 assert.equal(info.title,title);assert.equal(info.company,company)
 }
 const opaque=postingInfo('https://job-boards.greenhouse.io/northstar/jobs/12345')
 assert.equal(opaque.company,'Northstar');assert.equal(opaque.placeholder,true)
 const transfer={'text/uri-list':'# comment\nhttps://www.indeed.com/viewjob?jk=s-1456','text/html':'<a href="https://www.indeed.com/viewjob?jk=s-1456"><b>Data Analyst</b> at Northstar</a>'}
 const {url,label}=transferLink({getData:type=>transfer[type]||''})
 assert.equal(postingInfo(url,label).company,'Northstar')
 assert.equal(postingInfo(url,label).title,'Data Analyst')
})
test('job identity preserves distinct IDs and ignores tracking parameters or an extra apply suffix',()=>{
 const same=[
 ['https://www.linkedin.com/jobs/view/777777','https://linkedin.com/jobs/view/engineer-at-acme-777777?trackingId=click'],
 ['https://acme.com/jobs/engineer?utm_medium=a','https://www.acme.com/jobs/engineer/#apply'],
 ['https://jobs.lever.co/northstar/aabbccdd/apply','https://jobs.lever.co/northstar/aabbccdd?source=ref'],
 ['https://www.indeed.com/viewjob?jk=abc','https://indeed.com/jobs?vjk=abc&source=home']
 ]
 for(const [url,variant] of same)assert.equal(postingKey(url),postingKey(variant))
 assert.notEqual(postingKey('https://indeed.com/viewjob?jk=1'),postingKey('https://indeed.com/viewjob?jk=2'))
 assert.notEqual(postingKey('https://acme.com/#/job/12'),postingKey('https://acme.com/#/job/22'))
 for(const bad of ['javascript:alert(1)','file:///private','data:text/html,test','not a URL','https://a:b@abc.com/','http://',"ftp://test.org/jobs"])assert.equal(postingURL(bad),null)
 assert.equal(linkFromText('Find us at https://careers.acme.org/jobs/42.'),'https://careers.acme.org/jobs/42')
})
function transferTo(target,type,data){
 const event=new dom.window.Event(type,{bubbles:true,cancelable:true})
 event[type==='paste'?'clipboardData':'dataTransfer']={getData:key=>data[key]||''}
 target.dispatchEvent(event)
 return event.defaultPrevented
}
test('paste and drop save immediately, skip the long form, prevent duplicates and preserve stages and notes',()=>{
 const ui=runInFixture();ui.go('jobs')
 assert.ok(ui.main.innerHTML.includes('id="posting"'));assert.ok(!ui.main.innerHTML.includes('id="jt"'))
 const data={'text/plain':'https://www.linkedin.com/jobs/view/front-end-engineer-at-acme-9999999'}
 const prevented=transferTo(ui.main.querySelector('#posting'),'paste',data)
 assert.ok(prevented);assert.equal(ui.s.jobs.length,1);assert.equal(ui.s.jobs[0].stage,'Saved')
 assert.equal(ui.s.jobs[0].company,'Acme')
 ui.s.jobs[0].stage='Interview';ui.s.jobs[0].notes='Keep my notes'
 transferTo(ui.main.querySelector('.tracker'),'drop',{'text/uri-list':'https://linkedin.com/jobs/view/9999999?trk=share'})
 assert.equal(ui.s.jobs.length,1);assert.equal(ui.s.jobs[0].stage,'Interview')
 ui.s.jobs=[];ui.readData();assert.equal(ui.s.jobs[0].notes,'Keep my notes')
 transferTo(ui.main.querySelector('.tracker'),'drop',{'text/plain':'https://jobs.lever.co/brand/7382befe-405c-4b8c-8e86-697686aa891b'})
 assert.equal(ui.s.jobs.length,2);assert.equal(ui.s.jobs[0].company,'Brand')
 assert.equal(ui.savePosting(''),false)
 assert.equal(ui.savePosting('javascript:alert(1)'),false)
 assert.equal(ui.s.jobs.length,2)
})
test('tracking from a report uses one optional link and carries over the score, role and selected version',()=>{
 const ui=runInFixture();ui.sample();ui.s.pref='v1'
 ui.entry('',true)
 const slot=ui.nodes.get('#dialogBody')
 assert.ok(slot.querySelector('#posting'))
 assert.equal(slot.querySelector('#jt'),null)
 slot.querySelector('#posting').value='https://example.org/jobs/6543'
 slot.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))
 assert.equal(slot.childElementCount,0)
 assert.equal(ui.s.jobs[0].title,'Product Designer');assert.equal(ui.s.jobs[0].company,'Northstar')
 assert.equal(ui.s.jobs[0].score,ui.s.report.score);assert.equal(ui.s.jobs[0].ver,'v1')
 ui.entry(ui.s.jobs[0].id)
 assert.ok(ui.dialog.innerHTML.includes('id="jt"'));assert.ok(ui.dialog.innerHTML.includes('Notes'))
 ui.sample();ui.s.j+='\nhttps://jobs.apple.com/en-us/details/1234567/ios-developer';ui.entry('',true)
 assert.equal(ui.s.page,'jobs');assert.equal(ui.s.jobs.length,2)
})


test('a link dropped on the navigation tab saves from the scanner without losing the current report',()=>{
 const ui=runInFixture();ui.sample()
 const original=ui.s.r,link='https://careers.example.com/jobs/senior-analyst'
 let prevented=false
 const tab={classList:{remove(){}},closest(){return tab}}
 ui.events.drop({target:tab,preventDefault(){prevented=true},dataTransfer:{getData:k=>k==='text/uri-list'?link:''}})
 assert.ok(prevented)
 assert.equal(ui.s.jobs[0].title,'Senior Analyst')
 assert.equal(ui.s.jobs[0].url,link)
 assert.equal(ui.s.page,'jobs')
 ui.go('scan');assert.equal(ui.s.page,'studio');assert.equal(ui.s.tool,'match');assert.equal(ui.s.r,original)
})
test('interactive sign-in switches between local, verified email, recovery and the Google provider',async()=>{
 const ui=runInFixture()
 await new Promise(resolve=>setImmediate(resolve))
 ui.showAccount()
 assert.match(ui.dialog.innerHTML,/Sign in on this device/)
 assert.match(ui.dialog.innerHTML,/type="password"/)
 assert.match(ui.dialog.innerHTML,/autocomplete="current-password"/)
 assert.doesNotMatch(ui.dialog.innerHTML,/id="googleBtn"/)
 assert.match(ui.dialog.innerHTML,/Google sign-in and sync need the connected website/)
 ui.showAccount('create')
 assert.match(ui.dialog.innerHTML,/autocomplete="new-password"/)
 assert.match(ui.dialog.innerHTML,/minlength="12"/)
 assert.match(ui.dialog.innerHTML,/Remember me here for 30 days/)
 let calls=0
 ui.accountState.cloud={kind:'cloud',google:async persist=>{
  calls++;assert.equal(persist,true)
  return {kind:'cloud',email:'hello@example.org',id:'u',initial:{ver:[],jobs:[]},logout:async()=>{}}
 }}
 ui.showAccount('reset')
 assert.doesNotMatch(ui.dialog.innerHTML,/type="password"/)
 assert.match(ui.dialog.innerHTML,/Send reset link/)
 ui.showAccount()
 assert.match(ui.dialog.innerHTML,/Forgot password/)
 assert.match(ui.dialog.innerHTML,/id="googleBtn" type="button">/)
 ui.nodes.get('#authEmail').value=''
 ui.nodes.get('#authPass').value=''
 Object.assign(ui.nodes.get('#accountForm'),{elements:[],isConnected:true})
 // Use the same selector as the browser, which resolves the checkbox on demand.
 ui.nodes.set('#rememberAccount',{checked:true})
 await ui.nodes.get('#googleBtn').onclick()
 assert.equal(calls,1)
 assert.equal(ui.s.owner,'cloud:u')
 assert.match(ui.profilePanel(),/hello@example.org/)
 assert.match(ui.profilePanel(),/Sign out/)
 await ui.logoutAccount()
 assert.equal(ui.s.owner,'offline')
})
test('guest storage stays separate, pending writes are serialized and logout removes drafts',async()=>{
 const ui=runInFixture()
 await new Promise(resolve=>setImmediate(resolve))
 ui.savePosting('https://example.org/jobs/guest')
 const prior=[...ui.storage.entries()]
 const writes=[]
 let release
 const account={kind:'device',id:'local-123',email:'test@example.org',initial:{jobs:[],ver:[]},
 async save(rows){writes.push(rows);if(writes.length===1)await new Promise(resolve=>{release=resolve})},async logout(){}}
 ui.startWorkspace(account)
 assert.equal(ui.s.jobs.length,0)
 assert.match(ui.profilePanel(),/Copy guest saves/)
 ui.savePosting('https://example.org/jobs/designer')
 ui.savePosting('https://example.org/jobs/developer')
 assert.equal(account.dirty,true)
 assert.equal(writes.length,1)
 release()
 await account.writing
 assert.equal(writes.length,2);assert.equal(writes[1].jobs.length,2)
 assert.deepEqual([...ui.storage.entries()],prior)
 ui.sample();await ui.action('tool','rewrite')
 assert.ok(ui.s.drafts.rewrite)
 await ui.logoutAccount()
 assert.equal(ui.s.jobs.length,1);assert.match(ui.s.jobs[0].url,/guest/)
 assert.equal(ui.s.r,'');assert.equal(ui.s.j,'');assert.equal(ui.s.report,null)
 assert.deepEqual(ui.s.drafts,{})
 assert.equal(ui.accountState.user,null);assert.equal(ui.s.owner,'offline')
 assert.equal(ui.dialog.innerHTML,'')
})
test('sign-in markup cannot inject account names and sync failures are recoverable',async()=>{
 const ui=runInFixture()
 await new Promise(resolve=>setImmediate(resolve))
 const account={kind:'cloud',id:'abc',email:'<svg onload=bad() style="">@example.org',initial:{jobs:[],ver:[]},async save(){throw Error('conflict')}}
 ui.startWorkspace(account)
 assert.ok(!ui.profilePanel().includes('<svg onload'))
 ui.savePosting('https://example.org/jobs/first')
 await account.writing
 assert.equal(account.dirty,true)
 assert.match(ui.profilePanel(),/Retry save/)
 assert.doesNotMatch(ui.profilePanel(),/Refresh saved data/)
 assert.match(ui.profilePanel(),/Reload saved copy/)
 assert.match(ui.profilePanel(),/Another window saved changes/)
 account.save=async()=>{}
 await ui.queueWorkspace()
 assert.equal(account.dirty,false)
 const demo={projectId:'test-xyz',appId:'test',apiKey:'test',authDomain:'test-xyz.firebaseapp.com'}
 assert.equal(ui.validFirebaseConfig({...demo,authDomain:'external.example'}),null)
 assert.deepEqual(ui.validFirebaseConfig({...demo,extra:1}),demo)
})
test('Remember this scan is opt-in, flushes draft edits on sign-out, and reopens only that scan',async()=>{
 const ui=runInFixture()
 await new Promise(resolve=>setImmediate(resolve))
 let data={jobs:[],ver:[]}
 function login(){ui.startWorkspace({kind:'device',id:'id',email:'user@example.org',initial:structuredClone(data),async save(next){data=structuredClone(next)},async logout(){}})}
 login();ui.sample()
 assert.match(ui.main.innerHTML,/aria-label="Remember this scan" aria-checked="false"/)
 assert.equal(data.ver.length,0)
 await ui.action('rememberScan')
 assert.equal(data.ver.length,1)
 const savedId=data.ver[0].id
 assert.equal(data.ver[0].remember,true)
 ui.go('history')
 await ui.action('renameV',savedId)
 submitVersion(ui,'Working copy')
 ui.go('studio')
 await ui.action('tool','rewrite')
 fillField(ui,'#draft','My remembered revision')
 await ui.logoutAccount()
 assert.equal(data.ver[0].drafts.rewrite.text,'My remembered revision')
 assert.equal(ui.s.r,'')
 login()
 assert.equal(ui.s.page,'studio');assert.equal(ui.s.tool,'rewrite')
 assert.equal(ui.s.rememberId,savedId)
 assert.equal(ui.s.ver[0].name,'Working copy')
 assert.equal(ui.s.drafts.rewrite.text,'My remembered revision')
 ui.sample();await ui.action('tool','rewrite')
 assert.equal(ui.s.rememberId,'')
 fillField(ui,'#draft','Entirely unrelated')
 await ui.logoutAccount()
 assert.equal(data.ver[0].drafts.rewrite.text,'My remembered revision')
 login()
 await ui.action('rememberScan')
 assert.equal(data.ver[0].remember,false)
 await ui.logoutAccount();login()
 assert.equal(ui.s.page,'history')
 assert.equal(ui.s.r,'')
})
test('real encryption through the account form keeps device saves separate after a fresh page load',async()=>{
 const vault=new Map()
 const {deviceAccounts}=await import('./src/device-accounts.mts')
 const device=()=>deviceAccounts(async()=>async(id,fn)=>{
  const prev=structuredClone(vault.get(id))
  if(fn){const next=fn(prev);if(next===null)vault.delete(id);else if(next!==undefined)vault.set(id,structuredClone(next))}
  return prev
 })
 async function form(mode,pw){
  const ui=runInFixture()
  await new Promise(resolve=>setImmediate(resolve))
  ui.accountState.local=device()
  ui.showAccount(mode)
  const form=ui.nodes.get('#accountForm')
  Object.assign(form,{elements:[],isConnected:true,reportValidity:()=>true})
  const password=ui.nodes.get('#authPass')
  password.value=pw
  ui.nodes.get('#authEmail').value='local.profile@example.org'
  ui.nodes.set('#rememberAccount',{checked:false})
  form.onsubmit({preventDefault(){}})
  assert.ok(ui.accountState.busy)
  while(ui.accountState.busy)await new Promise(resolve=>setTimeout(resolve,3))
  assert.equal(password.value,'')
  return ui
 }
 const pw='synthetic passphrase 001'
 const a=await form('create',pw)
 assert.equal(a.accountState.user.kind,'device')
 a.sample()
 await a.action('rememberScan')
 a.savePosting('https://example.com/jobs/product-designer')
 await a.logoutAccount()
 assert.ok(![...a.storage.keys()].some(k=>k.startsWith('rm3:device')))
 const reject=await form('login','different synthetic phrase')
 assert.equal(reject.accountState.user,null)
 assert.ok(reject.nodes.get('#authMessage').textContent.includes('match'))
 const b=await form('login',pw)
 assert.equal(b.s.jobs[0].title,'Product Designer')
 assert.equal(b.s.page,'studio');assert.equal(b.s.tool,'match')
 assert.equal(b.s.ver[0].remember,true)
 assert.equal(b.s.r,b.s.ver[0].r)
 await b.logoutAccount()
 assert.equal(b.s.jobs.length,0)
 assert.equal(await device().resume(),null)
})

test('file picker and drop share a 50 MB limit, checked before reading any file',async()=>{
 const ui=runInFixture()
 const size=50*1024*1024
 assert.match(ui.main.innerHTML,/Up to 50 MB/)
 ui.about('help')
 assert.match(ui.dialog.innerHTML,/up to 50 MB/)
 assert.doesNotMatch(src,/\b5 MB\b/)
 for(const name of ['resume.pdf','resume.docx','resume.TXT']){
  let read=false
  const access=async()=>{read=true;throw Error('opened file')}
  const file={name,size:size+1,text:access,arrayBuffer:access}
  await assert.rejects(ui.parseFile(file),/up to 50 MB/)
  assert.equal(read,false)
  await assert.rejects(ui.parseFile({...file,size}),/opened file/)
  assert.equal(read,true)
 }
 const textFile=new File([r],'resume.txt')
 assert.equal(await ui.parseFile(textFile),r)
 const big=new File([new Uint8Array(size).fill(65)],'big.txt')
 const text=await ui.parseFile(big)
 assert.ok(text.length>40000&&text.length<size)
})
test('the footer keeps the bold credit outside the three icon-only profile links',()=>{
 const footer=html.match(/<footer>[\s\S]*?<\/footer>/)[0]
 assert.match(footer,/<div class="creator">\s*<span>Made by <strong>Shawn Takhirov<\/strong><\/span>/)
 const profiles={GitHub:'https://github.com/Shawn0779',LinkedIn:'https://www.linkedin.com/in/shawntakhirov/',Instagram:'https://www.instagram.com/shawnsh00ter/'}
 const links=[...footer.split('<span class="flinks">')[0].matchAll(/<a ([^>]+)>([\s\S]*?)<\/a>/g)]
 assert.equal(links.length,3)
 for(const [service,url] of Object.entries(profiles)){
  const link=links.find(([,attrs])=>attrs.includes('href="'+url+'"'))
  assert.ok(link,service)
  assert.match(link[1],/target="_blank" rel="noopener noreferrer"/)
  assert.ok(link[1].includes('aria-label="Shawn Takhirov on '+service+' (opens in a new tab)"'))
  assert.match(link[2],/^\s*<svg [^>]*aria-hidden="true"[^>]*fill="currentColor"[^>]*><path [^>]+\/><\/svg>\s*$/)
 }
 assert.doesNotMatch(html,/\.creator\s*\{[^}]*display:\s*none/)
 for(const name of ['How scoring works','Privacy','Help'])assert.ok(footer.includes(name))
})
test('practice uses the selected requirement and keeps feedback out of saved drafts',async()=>{
 const {answerFeedback}=await import('./src/engine.mts')
 assert.deepEqual(answerFeedback('Design mobile screens with Figma','I built a prototype in Figma and reduced mistakes by 10%.').map(r=>r[0]),[true,true,true])
 assert.deepEqual(answerFeedback('Write SQL queries','My team is friendly.').map(r=>r[0]),[false,false,false])
 const ui=runInFixture()
 ui.sample();await ui.action('tool','interview')
 const start=ui.draft().text
 await ui.action('practice')
 const field=ui.nodes.get('#answer')
 field.value='I built prototypes for my team.';field.oninput()
 ui.nodes.get('#feedback').onclick()
 assert.match(ui.nodes.get('#coaching').innerHTML,/Your contribution/)
 ui.nodes.get('#nextQ').onclick();assert.equal(field.value,'')
 ui.nodes.get('#prevQ').onclick();assert.match(field.value,/prototypes/)
 assert.equal(ui.draft().text,start)
 ui.nodes.get('#appendAnswer').onclick()
 assert.ok(ui.draft().text.endsWith(field.value))
 await ui.action('undoDraft');assert.equal(ui.draft().text,start)
})
test('draft review flags new claims and undo stays scoped to the active tool',async()=>{
 const ui=runInFixture()
 ui.sample();await ui.action('tool','rewrite')
 const before=ui.draft().text
 await ui.action('polish')
 const edit=ui.nodes.get('#polishedDraft')
 edit.value=before+'\nIncreased signups by 91%.';edit.oninput()
 assert.match(ui.nodes.get('#claimHint').textContent,/91%/)
 assert.equal(ui.draft().text,before)
 ui.nodes.get('#applyPolish').onclick()
 assert.equal(ui.draft().text,edit.value)
 await ui.action('tool','letter');assert.doesNotMatch(ui.main.innerHTML,/Undo change/)
 await ui.action('tool','rewrite');await ui.action('undoDraft');assert.equal(ui.draft().text,before)
})

test('Signed-in settings share one row layout and refresh in place',async()=>{
 for(const kind of ['cloud','device']){
  const ui=runInFixture()
  await new Promise(setImmediate)
  ui.savePosting('https://example.org/jobs/guest')
  const saved={...ui.s.jobs[0],id:'signed-in',url:'https://example.org/jobs/signed-in'}
  let loads=0
  ui.startWorkspace({kind,id:'example',email:'test@example.org',initial:{jobs:[],ver:[]},
   async load(){loads++;return {jobs:[saved],ver:[]}}})
  await ui.action('profile')
  const list=JSDOM.fragment(ui.dialog.innerHTML).querySelector('.privacyList')
  assert.deepEqual([...list.children].map(row=>row.dataset.act),
   ['importGuest','security','reloadSaved','appearance','help','signOut'])
  for(const row of list.children){
   assert.ok(row.matches('button.btn'))
   assert.ok(row.querySelector(':scope > svg[aria-hidden=true] path'))
   assert.ok(row.querySelector(':scope > span > small')?.textContent)
   assert.equal(row.classList.contains('disclosure'),['security','appearance','help'].includes(row.dataset.act))
  }
  const refresh=list.querySelector('[data-act=reloadSaved]')
  assert.match(refresh.querySelector('small').textContent,kind==='cloud'?/jobs and versions/:/device/)
  await ui.action(refresh.dataset.act)
  assert.equal(loads,1)
  assert.ok(ui.dialog.open)
  const updated=JSDOM.fragment(ui.dialog.innerHTML)
  assert.equal(updated.querySelector('.summaryFooter [data-act=allJobs]').textContent,'1 job')
  assert.ok(updated.querySelector('[data-act=reloadSaved] small[role=status]'))
 }
})

test('Back follows the settings menus without leaking into a new dialog',async()=>{
 const ui=runInFixture()
 await new Promise(setImmediate)
 const panel=()=>JSDOM.fragment(ui.dialog.innerHTML)
 const back=async (destination,label)=>{
  const arrow=panel().querySelector('.sheetBack')
  assert.equal(arrow?.getAttribute('aria-label'),'Back to '+label)
  assert.equal(arrow.dataset.act,destination)
  await ui.action(arrow.dataset.act)
  assert.ok(ui.dialog.open)
 }
 await ui.action('profile')
 for(const item of ['editName','signIn','help','security']){
  assert.equal(panel().querySelector('.sheetBack'),null)
  await ui.action(item)
  if(item==='security'){
   for(const child of ['privacy','signIn','wipe']){
    await ui.action(child)
    await back('security','Security & data')
    assert.ok(panel().querySelector('#backupFile'))
   }
  }
  await back('profile','settings')
  assert.ok(panel().querySelector('.accountSummary'))
 }
 await ui.action('security')
 const done=panel().querySelector('.securityNav [data-act="close"]')
 assert.equal(done.textContent,'Done')
 await ui.action(done.dataset.act)
 assert.equal(ui.dialog.open,false)
 await ui.action('signIn')
 assert.equal(panel().querySelector('.sheetBack'),null)
})

test('settings are free for guests and security controls respect the active sign-in method',async()=>{
 const ui=runInFixture()
 await new Promise(resolve=>setImmediate(resolve))
 await ui.action('profile')
 assert.match(ui.dialog.innerHTML,/Security &amp; data/)
 assert.doesNotMatch(ui.dialog.innerHTML,/Clear workspace|premium|plans|upgrade|Pro preview/i)
 await ui.action('security')
 assert.match(ui.dialog.innerHTML,/Guest access/)
 const panel=JSDOM.fragment(ui.dialog.innerHTML)
 assert.deepEqual([...panel.querySelectorAll('.securityGrid h3')].map(h=>h.textContent),
  ['Guest access','Saved data','Resume privacy','Backups'])
 assert.deepEqual([...panel.querySelectorAll('.backupActions button')].map(b=>b.dataset.act),['backup','restoreBackup'])
 assert.ok(panel.querySelector('.securityNav [data-act="wipe"]'))
 assert.doesNotMatch(ui.dialog.innerHTML,/Turn off automatic unlock|Reset password/)
 await ui.action('profile')
 assert.doesNotMatch(ui.dialog.innerHTML,/securityGrid/)
 assert.match(ui.dialog.innerHTML,/Security &amp; data/)
 const user={id:'private',kind:'device',expires:Date.now()+600000,initial:{jobs:[],ver:[]},logout:async()=>{}}
 ui.startWorkspace(user)
 let forgotten=''
 ui.accountState.local.forget=async id=>{forgotten=id}
 await ui.action('security')
 assert.match(ui.dialog.innerHTML,/Turn off automatic unlock/)
 await ui.action('forgetDevice','',{isConnected:true})
 assert.equal(forgotten,'private')
 assert.equal(ui.accountState.user,user)
 assert.match(ui.dialog.innerHTML,/Automatic unlock is off/)
 assert.doesNotMatch(ui.dialog.innerHTML,/Turn off automatic unlock/)
 await ui.logoutAccount()
 let sent=0
 ui.accountState.cloud={reset:async()=>{sent++}}
 const online={kind:'cloud',id:'verified',email:'test@example.org',providers:['google.com'],initial:{jobs:[],ver:[]}}
 ui.startWorkspace(online)
 await ui.action('security')
 assert.doesNotMatch(ui.dialog.innerHTML,/Reset password/)
 online.providers.push('password')
 await ui.action('security')
 assert.match(ui.dialog.innerHTML,/Reset password/)
 await ui.action('resetSigned')
 assert.equal(sent,0)
 await ui.nodes.get('#confirmReset').onclick()
 assert.equal(sent,1)
})
test('an optional on-device model returns a reviewable draft and closing aborts a pending request',async()=>{
 const ui=runInFixture()
 ui.sample();await ui.action('tool','rewrite')
 const first=ui.draft(),saved=globalThis.LanguageModel
 let aborted=false,destroyed=0
 globalThis.LanguageModel={availability:async()=>'available',create:async()=>({
  prompt:async()=>first.text+'\nAdded a claim of 97%.',
  destroy:()=>{destroyed++}
 })}
 try{
  await ui.action('generate')
  assert.match(ui.dialog.innerHTML,/Review AI input/)
  ui.dialog.querySelectorAll=()=>[]
  ui.nodes.set('#aiPayload',{value:'safe synthetic example'})
  ui.nodes.set('#aiMsg',{isConnected:true})
  await ui.action('aiLocal')
  assert.equal(destroyed,1)
  assert.equal(ui.draft(),first)
  assert.match(ui.dialog.innerHTML,/Review draft edits/)
  assert.match(ui.dialog.innerHTML,/97%/)
  await ui.action('close')
  await ui.action('generate')
  globalThis.LanguageModel.create=async({signal})=>({
   prompt:()=>new Promise(resolve=>signal.addEventListener('abort',()=>{aborted=true;resolve('late answer')})),
   destroy:()=>{destroyed++}
  })
  const pending=ui.action('aiLocal')
  await new Promise(resolve=>setImmediate(resolve))
  await ui.action('close')
  await pending
  assert.ok(aborted)
  assert.equal(destroyed,2)
  assert.equal(ui.draft(),first)
 }finally{if(saved)globalThis.LanguageModel=saved;else delete globalThis.LanguageModel}
})
test('the browser worker matches the local engine and discards stale scan results',async()=>{
 const original=globalThis.Worker
 const urls=[],jobs=[]
 const makeURL=URL.createObjectURL,revoke=URL.revokeObjectURL
 URL.createObjectURL=blob=>{urls.push(blob);return 'blob:local'}
 let revoked=0
 URL.revokeObjectURL=()=>revoked++
 globalThis.Worker=class {
  constructor(){jobs.push(this)}
  postMessage(args){this.args=args}
  terminate(){this.dead=true}
 }
 try{
  const ui=runInFixture()
  ui.main.removeAttribute=()=>{}
  ui.sample()
  assert.equal(jobs.length,1)
  const source=await urls[0].text()
  let result
  Function('postMessage','onmessage',source+';return onmessage')(r=>{result=r})({data:jobs[0].args})
  assert.deepEqual(result,report)
  ui.go('jobs')
  assert.equal(revoked,1)
  assert.ok(jobs[0].dead)
  jobs[0].onmessage({data:result})
  assert.equal(ui.s.page,'jobs')
  assert.equal(ui.s.report,null)
  ui.sample()
  jobs[1].onmessage({data:result})
  assert.equal(ui.s.report.score,report.score)
  assert.equal(revoked,2)
  ui.action('tool','rewrite')
  const draft=ui.draft()
  ui.action('recheck')
  ui.nodes.get('#dialog [data-act="yes"]').onclick()
  assert.equal(jobs.length,2,'An immediate rescan reuses the idle engine')
  ui.about('profile')
  assert.ok(jobs[1].dead)
  jobs[1].onmessage({data:{score:0}})
  assert.equal(ui.s.report.score,report.score)
  assert.equal(ui.draft(),draft)
  ui.sample()
  assert.equal(jobs.length,3,'Cancelled engines are never reused')
  jobs[2].onmessage({data:result})
  assert.equal(jobs[2].onmessage,null)
  assert.equal(jobs[2].onerror,null)
  ui.events['window-pagehide']()
  assert.ok(jobs[2].dead)
 }finally{
  if(original)globalThis.Worker=original;else delete globalThis.Worker
  URL.createObjectURL=makeURL;URL.revokeObjectURL=revoke
 }
})
test('choosing guest during either phase of login rejects a late sign-in before the sheet finishes moving',async()=>{
 for(const phase of ['auth','forget']){
  const ui=runInFixture(false)
  await new Promise(resolve=>setImmediate(resolve))
  let release,loggedOut=false
  const gate=new Promise(resolve=>{release=resolve})
  ui.accountState.local.forget=async()=>{if(phase==='forget')await gate}
  ui.accountState.cloud={kind:'cloud',google:async()=>{
   if(phase==='auth')await gate
   return {kind:'cloud',id:'example',initial:{jobs:[],ver:[]},logout:async()=>{loggedOut=true}}
  }}
  ui.showAccount()
  Object.assign(ui.nodes.get('#accountForm'),{elements:[],isConnected:true})
  ui.nodes.set('#rememberAccount',{checked:false})
  const login=ui.nodes.get('#googleBtn').onclick()
  await new Promise(resolve=>setImmediate(resolve))
  ui.closeSheet()
  assert.ok(ui.dialog.open)
  release();await login
  assert.equal(ui.accountState.user,null)
  assert.ok(loggedOut)
 }
})
test('long model edits only replace the reviewed passage and keep a unique last line',async()=>{
 const ui=runInFixture()
 ui.sample();await ui.action('tool','rewrite')
 const text='A first line.\n'+'• I created prototypes for the website.\n'.repeat(118)+'Last unique line.'
 ui.s.drafts.rewrite={text,source:'Edited draft'}
 const parts=ui.draftSections(text)
 assert.ok(parts.length>=3)
 assert.match(ui.prepared(parts.at(-1).body,true),/Last unique line/)
 assert.doesNotMatch(ui.prepared(parts[0].body,true),/Last unique line/)
 const saved=globalThis.LanguageModel
 globalThis.LanguageModel={availability:async()=>'available',create:async()=>({prompt:async()=> 'New paragraph',destroy(){}})}
 try{
  ui.nodes.set('#aiPayload',{value:''})
  await ui.action('generate')
  const picker=ui.nodes.get('#aiSection')
  picker.value='1';picker.onchange()
  ui.dialog.querySelectorAll=()=>[]
  ui.nodes.set('#aiMsg',{isConnected:true})
  await ui.action('aiLocal')
  const result=text.slice(0,parts[1].start)+'New paragraph'+text.slice(parts[1].end)
  assert.ok(ui.dialog.innerHTML.includes(result))
  assert.equal(ui.draft().text,text)
 }finally{if(saved)globalThis.LanguageModel=saved;else delete globalThis.LanguageModel}
})

async function submitName(ui,value){
 await ui.action('editName')
 const input=ui.nodes.get('#displayName')
 input.value=value
 input.readOnly=false
 input.oninput()
 await ui.nodes.get('#nameForm').onsubmit({preventDefault(){}})
}
test('guest name can be added, edited, canceled and removed independently of a resume',async()=>{
 const ui=runInFixture()
 ui.sample()
 const before=ui.s.r
 assert.match(ui.profilePanel(),/Add name/)
 await submitName(ui,'  Jamie   Chen ')
 assert.match(ui.dialog.innerHTML,/Jamie Chen/)
 assert.match(ui.dialog.innerHTML,/>Edit<\/button>/)
 assert.match(ui.nodes.get('.profile').innerHTML,/JC/)
 await ui.action('editName')
 ui.nodes.get('#displayName').value='Unsaved'
 await ui.action('profile')
 assert.match(ui.dialog.innerHTML,/Jamie Chen/)
 await submitName(ui,'D\'Angelo & Co')
 assert.match(ui.dialog.innerHTML,/D&#39;Angelo &amp; Co/)
 assert.equal(ui.s.r,before)
 await submitName(ui,'')
 assert.match(ui.profilePanel(),/Add name/)
 assert.equal(ui.storage.get('rm3:offline:displayName'),'')
})
test('names reject markup, invisible overrides and excessive length without losing saved text',async()=>{
 const ui=runInFixture()
 await submitName(ui,'Renée')
 for(const bad of ['<img onerror=alert()>','\u202eprofile','\u200b','a'.repeat(61)]){
  await submitName(ui,bad)
  assert.ok(ui.nodes.get('#saveName').disabled)
  assert.match(ui.nodes.get('#nameError').textContent,/60/)
  assert.match(ui.profilePanel(),/Renée/)
 }
})
test('device rename survives jobs and refresh, stays separate from guests and rolls back on conflict',async()=>{
 const ui=runInFixture()
 await submitName(ui,'Guest Person')
 let row
 const user={kind:'device',id:'1',email:'casey@example.org',initial:{jobs:[],ver:[]},save:async next=>{row=next},load:async()=>({...row,displayName:'Latest'}),logout:async()=>{}}
 ui.startWorkspace(user)
 assert.doesNotMatch(ui.profilePanel(),/Guest Person/)
 await submitName(ui,'Avery')
 await ui.queueWorkspace()
 assert.equal(row.displayName,'Avery')
 await ui.refreshWorkspace()
 assert.match(ui.profilePanel(),/Latest/)
 user.save=async()=>{throw Error('conflict')}
 await submitName(ui,'Draft')
 assert.match(ui.nodes.get('#nameError').textContent,/Another window/)
 assert.equal(ui.nodes.get('#displayName').value,'Draft')
 assert.match(ui.profilePanel(),/Latest/)
 await ui.logoutAccount(true)
 assert.match(ui.profilePanel(),/Guest Person/)
 assert.doesNotMatch(ui.profilePanel(),/Latest|Avery|Draft/)
})
test('cloud rename errors keep the draft, late completion cannot reopen a signed-out profile',async()=>{
 const ui=runInFixture()
 const user={kind:'cloud',id:'2',email:'casey@example.org',initial:{jobs:[],ver:[]},displayName:'Original',logout:async()=>{},setDisplayName:async()=>{throw Error('auth/network-request-failed')}}
 ui.startWorkspace(user)
 await submitName(ui,'New Name')
 assert.match(ui.nodes.get('#nameError').textContent,/internet connection/)
 assert.match(ui.profilePanel(),/Original/)
 let complete
 user.setDisplayName=()=>new Promise(resolve=>{complete=resolve})
 const pending=submitName(ui,'New Name')
 while(!complete)await new Promise(resolve=>setImmediate(resolve))
 await ui.logoutAccount()
 complete()
 await pending
 assert.equal(ui.dialog.open,false)
 assert.doesNotMatch(ui.profilePanel(),/Original|New Name/)
 assert.equal(ui.storage.has('rm3:offline:displayName'),false)
})

test('Match Studio accepts a resume alone, offers fixes, preserves the original and supports undo',async()=>{
 const ui=runInFixture()
 await ui.action('nav','scan')
 assert.equal(ui.nodes.get('#nav').innerHTML.match(/data-act="nav"/g).length,4)
 assert.match(ui.nodes.get('#nav').innerHTML,/Dashboard/)
 assert.doesNotMatch(ui.nodes.get('#nav').innerHTML,/AI studio|Scanner/i)
 assert.match(ui.nodes.get('#nav').innerHTML,/Match Studio/)
 assert.match(ui.main.innerHTML,/Scan resume/)
 assert.match(ui.main.innerHTML,/Optional/)
 await ui.action('text')
 assert.equal(ui.s.page,'scan')
 const cv='\nAvery Doe\nExperience\n• Created training guides for 12 people.\nReferences available upon request.'
 ui.s.r=cv
 await ui.action('analyze')
 assert.equal(ui.s.page,'studio')
 assert.match(ui.nodes.get('#nav').innerHTML,/data-value="scan" aria-current="page"/)
 assert.match(ui.main.innerHTML,/Estimated ATS score/)
 assert.doesNotMatch(ui.main.innerHTML,/Match report/)
 assert.equal(ui.draft().text,cv)
 const idx=ui.s.report.ats.items.findIndex(i=>i.title==='References statement')
 await ui.action('reviewFilter','Remove')
 assert.match(ui.main.querySelector('#advice').innerHTML,/References statement/)
 await ui.action('fixIssue',String(idx))
 assert.equal(ui.s.r,cv)
 assert.equal(ui.draft().text,cv.split('\n').slice(0,-1).join('\n'))
 assert.match(ui.main.querySelector('#atsScore').innerHTML,/from original/)
 await ui.action('undoDraft')
 assert.equal(ui.draft().text,cv)
 await ui.action('targetJob')
 ui.nodes.get('#targetText').value='We need customer service, Python and SQL to develop training guides.'
 await ui.nodes.get('#targetForm').onsubmit({preventDefault(){}})
 assert.equal(ui.s.report.ats.hasJob,true)
 assert.match(ui.main.innerHTML,/Match report/)
 assert.match(ui.main.innerHTML,/SQL/)
 assert.equal(ui.s.page,'studio')
 assert.equal(ui.s.tool,'match')
 assert.match(ui.nodes.get('#nav').innerHTML,/data-value="scan" aria-current="page"/)
 assert.match(ui.main.innerHTML,/Resume review/)
})
test('Match Studio invalidates stale feedback, rescans the edited draft and leaves other writing alone',async()=>{
 const ui=runInFixture()
 ui.sample();await ui.action('tool','rewrite')
 const letter=ui.draft('letter').text
 const original=ui.s.r
 fillField(ui,'#draft','too short')
 assert.match(ui.main.querySelector('#reviewState').textContent,/25/)
 fillField(ui,'#draft',original+'\n• Managed SQL reporting pipelines and reduced runtime by 40%.')
 await ui.action('reviewDraft')
 assert.match(ui.main.querySelector('#reviewState').textContent,/ATS estimate/)
 assert.equal(ui.s.r,original)
 assert.equal(ui.draft('letter').text,letter)
 assert.match(ui.main.querySelector('#atsScore').innerHTML,/from original/)
})
test('resume text cannot inject markup into recommendations and resume-only versions restore to studio',async()=>{
 const ui=runInFixture()
 ui.go('studio')
 ui.s.r='Alex Doe\nExperience\n• Worked on <img src=x onerror=alert(1)> sales reports.'
 await ui.action('analyze')
 assert.ok(!ui.main.innerHTML.includes('<img src=x'))
 assert.match(ui.main.innerHTML,/&lt;img/)
 await ui.action('save')
 submitVersion(ui,'Resume only')
 const id=ui.s.ver[0].id
 ui.s.r=''
 ui.restore(id)
 assert.equal(ui.s.page,'studio')
 assert.equal(ui.s.report.ats.hasJob,false)
})

test('Match Studio keeps a single selected tool, draft and application when leaving and returning',async()=>{
 const ui=runInFixture()
 ui.sample()
 ui.chooseTab(1)
 const scan=ui.s.report
 for(const key of ['rewrite','letter','interview','improve','match']){
  await ui.action('tool',key)
  const controls=ui.main.innerHTML.split('aria-label="Match Studio tools">')[1].split('</div>')[0]
  assert.equal(controls.match(/data-act="tool"/g).length,5)
  assert.equal(controls.match(/aria-pressed="true"/g).length,1)
  assert.ok(controls.includes('data-value="'+key+'" aria-label='))
  assert.match(ui.main.innerHTML,/data-act="save"/)
  assert.match(ui.main.innerHTML,/data-act="track"/)
  if(key==='letter'){
   fillField(ui,'#dcompany','Example & Co')
   fillField(ui,'#draft','My custom opening and closing')
  }
  for(const page of ['jobs','history']){
   await ui.action('nav',page)
   await ui.action('nav','scan')
   assert.equal(ui.s.tool,key)
   assert.equal(ui.s.report,scan)
   assert.equal(ui.s.page,'studio')
   assert.equal(ui.nodes.get('#nav').innerHTML.match(/aria-current="page"/g).length,1)
   assert.match(ui.nodes.get('#nav').innerHTML,/data-value="scan" aria-current="page"/)
  }
 }
 assert.equal(ui.s.tab,1)
 assert.match(ui.main.innerHTML,/Example &amp; Co/)
 await ui.action('tool','letter')
 assert.equal(ui.main.querySelector('#draft').value,'My custom opening and closing')
})

test('edits made just before a switch feed the match score, new writing and saved jobs without replacing the source',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const revised=r.replace('EXPERIENCE\n','EXPERIENCE\n• Built SQL dashboards for data visualization and A/B testing, reducing errors by 36%.\n')
 const next=scan(revised,j)
 assert.ok(next.score>report.score)
 fillField(ui,'#draft',revised)
 await ui.action('tool','match')
 assert.ok(ui.main.innerHTML.includes('<strong>'+next.score+'</strong>'))
 assert.match(ui.main.innerHTML,/from original/)
 assert.equal(ui.s.report.score,report.score)
 assert.equal(ui.s.r,r)
 ui.savePosting('https://example.org/jobs/analyst','',true)
 assert.equal(ui.s.jobs[0].score,next.score)
 await ui.action('nav','scan')
 for(const key of ['letter','interview','improve']){
  await ui.action('tool',key)
  assert.equal(ui.draft().text,tailored(next,revised,j,ui.s.details)[key])
 }
 await ui.action('tool','letter')
 assert.match(ui.draft().text,/SQL dashboards/)
 const custom='Keep this custom letter.'
 fillField(ui,'#draft',custom)
 await ui.action('tool','rewrite')
 fillField(ui,'#draft',r)
 await ui.action('tool','letter')
 assert.equal(ui.draft().text,custom)
 await ui.action('refresh')
 assert.equal(ui.draft().text,custom)
 ui.nodes.get('#dialog [data-act="yes"]').onclick()
 assert.equal(ui.draft().text,tailored(report,r,j,ui.s.details).letter)
 await ui.action('undoDraft')
 assert.equal(ui.draft().text,custom)
})

test('editing inputs is reversible, and replacing only the posting keeps the original and existing drafts',async()=>{
 const ui=runInFixture()
 ui.sample()
 const revised=r+'\n• Built a SQL reporting tool for 22 clients.'
 await ui.action('tool','rewrite')
 fillField(ui,'#draft',revised)
 await ui.action('tool','letter')
 fillField(ui,'#draft','My own introduction.')
 const update=(selector,value)=>{
  const field=ui.main.querySelector(selector)
  field.value=value
  field.dispatchEvent(new dom.window.Event('input',{bubbles:true}))
 }
 await ui.action('edit')
 update('#job','too short')
 await ui.action('analyze')
 assert.match(ui.main.querySelector('#jError').textContent,/25 characters/)
 update('#resume','A completely different resume for a new role.')
 await ui.action('nav','jobs')
 await ui.action('nav','scan')
 assert.match(ui.main.innerHTML,/A completely different resume/)
 await ui.action('backToStudio')
 assert.equal(ui.s.tool,'letter')
 assert.equal(ui.s.r,r)
 assert.equal(ui.s.j,j)
 assert.equal(ui.draft().text,'My own introduction.')
 await ui.action('edit')
 update('#job',' ')
 assert.equal(ui.main.querySelector('#analyzeLabel').textContent,'Scan resume')
 await ui.action('analyze')
 assert.equal(ui.s.tool,'rewrite')
 assert.equal(ui.draft().text,revised)
 assert.equal(ui.s.r,r)
 assert.doesNotMatch(ui.main.innerHTML,/Match report/)
 await ui.action('targetJob')
 const job='Data Analyst at Example\nBuild a SQL reporting tool for clients and process data with Python.'
 ui.nodes.get('#targetText').value=job
 ui.nodes.get('#targetForm').onsubmit({preventDefault(){}})
 assert.equal(ui.s.tool,'match')
 assert.equal(ui.s.report.score,scan(r,job).score)
 assert.ok(ui.main.innerHTML.includes('<strong>'+scan(revised,job).score+'</strong>'))
 assert.equal(ui.s.drafts.letter.text,'My own introduction.')
 assert.equal(ui.s.drafts.rewrite.text,revised)
 await ui.action('edit')
 update('#resume','Alex Doe\nExperience\nDelivered sales training for new employees.')
 await ui.action('analyze')
 assert.match(ui.dialog.innerHTML,/Replace this scan/)
 assert.equal(ui.s.r,r)
 ui.nodes.get('#dialog [data-act="yes"]').onclick()
 assert.match(ui.s.r,/Alex Doe/)
 assert.deepEqual(ui.s.drafts,{})
})

test('a quick save captures both the original and the scored draft, including after restore',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const revised=r+'\n• Analyzed A/B testing and SQL results for our mobile product.'
 fillField(ui,'#draft',revised)
 await ui.action('save')
 submitVersion(ui,'Revised version')
 const saved=ui.s.ver[0]
 assert.equal(saved.r,r)
 assert.equal(saved.drafts.rewrite.text,revised)
 assert.equal(saved.score,scan(revised,j).score)
 await ui.action('reset')
 ui.nodes.get('#dialog [data-act="yes"]').onclick()
 ui.restore(saved.id)
 assert.equal(ui.s.tool,'rewrite')
 assert.equal(ui.draft().text,revised)
 await ui.action('tool','match')
 assert.ok(ui.main.innerHTML.includes('<strong>'+saved.score+'</strong>'))
})

// React also schedules non-urgent renders after promise callbacks. Observe their
// DOM result instead of depending on which event loop turn performs a commit.
function rendered(root, predicate) {
 if(predicate())return Promise.resolve()
 return new Promise((resolve,reject)=>{
  const observer=new dom.window.MutationObserver(()=>{
   if(!predicate())return
   clearTimeout(timeout);observer.disconnect();resolve()
  })
  const timeout=setTimeout(()=>{observer.disconnect();reject(Error('Expected view update'))},2000)
  observer.observe(root,{childList:true,subtree:true,attributes:true,characterData:true})
 })
}

test('React report filters requirements, reveals supporting text, and releases the old view', async()=>{
 const ui=runInFixture()
 ui.sample()
 const container=ui.main.querySelector('#studioBody')
 const host=container.querySelector('#matchReport')
 const report=ui.s.report
 const incomplete=report.evidence.filter(item=>item.status!=='Strong')
 const map=host.querySelector('.coverage')
 map.querySelector('summary').click()
 const counts=Array.from(map.querySelectorAll('button'))
 assert.equal(counts.reduce((sum,b)=>sum+Number(b.textContent),0),report.evidence.length)
 const gap=counts.find(b=>b.getAttribute('aria-label').startsWith('Required · Gap'))
 assert.ok(gap)
 gap.click()
 await rendered(host,()=>gap.getAttribute('aria-pressed')==='true')
 const selected=[...host.querySelectorAll('.requirement')]
 assert.equal(selected.length,Number(gap.textContent))
 assert.ok(selected.every(row=>row.querySelector('.Required') && row.querySelector('.Gap')))
 gap.click()
 await rendered(host,()=>gap.getAttribute('aria-pressed')==='false')
 assert.equal(host.querySelectorAll('details.requirement').length,report.evidence.length)
 const filter=host.querySelector('.evidenceHeader button')
 assert.ok(filter)
 filter.click()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(filter.getAttribute('aria-pressed'),'true')
 assert.equal(host.querySelectorAll('details.requirement').length,incomplete.length)
 assert.equal(host.querySelector('.tag.Strong'),null)
 filter.click()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(host.querySelectorAll('details.requirement').length,report.evidence.length)

 ui.chooseTab(1)
 const skill=[...host.querySelectorAll('button.chip')].find(b=>b.textContent==='Figma')
 skill.click()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(skill.getAttribute('aria-pressed'),'true')
 assert.match(host.querySelector('#skillEvidence').textContent,/68 reusable components/)
 assert.equal(host.querySelectorAll('.warn[aria-pressed]').length,0)
 await ui.action('tool','rewrite')
 assert.equal(ui.main.contains(container),false)
 assert.equal(ui.main.contains(host),false)
 await ui.action('tool','match')
 assert.equal(ui.s.tab,1)
 assert.equal(ui.main.querySelector('.tabs .active').getAttribute('aria-label'),'Skills & keywords')
 assert.equal(ui.main.querySelector('#skillEvidence b'),null)
})

test('user text in React evidence and skill excerpts stays plain text', async()=>{
 const ui=runInFixture()
 const injection='<img src=x onerror=alert(1)>'
 ui.s.r='Built SQL reports for our clients. '+injection+' Built Python tools for data analysis.'
 ui.s.j='Developer\nBuild Python tools for data analysis.\nPresent SQL reports to '+injection+'.'
 await ui.action('analyze')
 const host=ui.main.querySelector('#matchReport')
 assert.ok(host.textContent.includes(injection))
 assert.equal(host.querySelector('img'),null)
 ui.chooseTab(1)
 const skill=[...host.querySelectorAll('button.chip')].find(b=>b.textContent==='Python')
 skill.click()
 await new Promise(resolve=>setImmediate(resolve))
 assert.ok(host.querySelector('#skillEvidence').textContent.includes(injection))
 assert.equal(host.querySelector('img'),null)
})

test('help and privacy describe the Python service only in the local edition',()=>{
 for(const enabled of [false,true]){
  const ui=runInFixture(true,enabled)
  for(const page of ['help','privacy']){
   ui.about(page)
   assert.equal(ui.dialog.innerHTML.includes('Find related examples'),enabled)
  }
 }
})

test('the Python comparison is optional, limited to previewed excerpts and independent of scoring', async t=>{
 const basic=runInFixture()
 basic.sample()
 assert.equal(basic.main.querySelector('.related'),null)
 const requests=[]
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 globalThis.fetch=async(url,options)=>{
  if(url==='./firebase.web.json')return Response.json({})
  requests.push({url,options})
  return Response.json({matches:[{requirement:0,example:0,concepts:['Accessibility']}]})
 }
 const ui=runInFixture(true,true)
 ui.sample()
 const initial=JSON.stringify(ui.s.report)
 const panel=ui.main.querySelector('.related')
 assert.ok(panel)
 panel.querySelector('summary').click()
 panel.querySelector('.excerptPreview summary').click()
 assert.equal(requests.length,0)
 panel.querySelector('.runRelated button').click()
 await rendered(ui.main,()=>ui.main.querySelector('.relatedPair'))
 assert.equal(requests.length,1)
 const {url,options}=requests[0]
 assert.equal(url,'/api/related-experience')
 assert.equal(options.mode,'same-origin')
 assert.equal(options.redirect,'error')
 assert.equal(options.credentials,'omit')
 assert.ok(!options.body.includes('jordan@example.com'))
 assert.ok(!options.body.includes('555-0172'))
 const body=JSON.parse(options.body)
 assert.deepEqual(Object.keys(body).sort(),['examples','excluded','requirements'])
 assert.deepEqual([...panel.querySelectorAll('.excerptPreview li')].map(el=>el.textContent),[...body.requirements,...body.examples])
 assert.equal(ui.main.querySelector('.relatedPair blockquote').textContent,body.examples[0])
 const filter=ui.main.querySelector('.evidenceHeader button')
 filter.click()
 await rendered(ui.main,()=>!ui.main.querySelector('.relatedPair'))
 assert.match(ui.main.querySelector('.relatedStatus').textContent,/hidden by the filter/)
 filter.click()
 await rendered(ui.main,()=>ui.main.querySelector('.relatedPair'))
 assert.equal(JSON.stringify(ui.s.report),initial)
 ui.chooseTab(3);ui.chooseTab(0)
 assert.ok(ui.main.querySelector('.relatedPair'))
 assert.equal(requests.length,1)
})

test('unavailable or invalid Python responses leave the report usable and requests cancel on exit', async t=>{
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 let signal, release
 globalThis.fetch=async(url,options)=>{
  if(url==='./firebase.web.json')return Response.json({})
  signal=options.signal
  return new Promise((resolve,reject)=>{
   release=resolve
   signal.addEventListener('abort',()=>reject(Error('Cancelled')))
  })
 }
 const ui=runInFixture(true,true)
 ui.sample()
 const button=ui.main.querySelector('.runRelated button')
 for(const response of [new Response(null,{status:503}),Response.json({matches:[{requirement:0,example:9999,concepts:['example']}]})]){
  button.click()
  await rendered(button,()=>button.disabled)
  release(response)
  await rendered(button,()=>button.textContent==='Try again' && !button.disabled)
  assert.match(button.textContent,/Try again/)
  assert.ok(ui.main.querySelector('.scorepanel'))
 }
 button.click()
 await rendered(button,()=>button.disabled)
 assert.ok(button.disabled)
 assert.equal(signal.aborted,false)
 await ui.action('tool','rewrite')
 assert.equal(signal.aborted,true)
 assert.equal(ui.s.tool,'rewrite')
 assert.equal(ui.main.querySelector('.related'),null)
})

test('rescore, filters and print controls keep the native draft and selection intact',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const editor=ui.main.querySelector('#draft')
 const revision=editor.value+'\n• Built SQL dashboards and tracked key metrics for 12 stores.'
 editor.value=revision
 const start=revision.indexOf('SQL dashboards')
 editor.setSelectionRange(start,start+14)
 editor.dispatchEvent(new dom.window.Event('input',{bubbles:true}))
 assert.ok(ui.main.querySelector('#atsScore.outdated'))
 assert.equal(ui.main.querySelector('.issue'),null)
 await ui.action('reviewDraft')
 assert.equal(ui.main.querySelector('#atsScore.outdated'),null)
 assert.equal(ui.main.querySelector('.ring strong').textContent,String(scan(revision,j).ats.score))
 for(const filter of ['Add','Improve','Remove','All']){
  await ui.action('reviewFilter',filter)
  assert.equal(ui.main.querySelector('.issueFilters [aria-pressed=true]').dataset.value,filter)
  assert.equal(ui.main.querySelector('#draft'),editor)
  assert.equal(editor.value,revision)
  assert.equal(editor.value.slice(editor.selectionStart,editor.selectionEnd),'SQL dashboards')
 }
 for(const action of ['compare','copy','download','printDraft','reviewDraft','targetJob']){
  assert.ok(ui.main.querySelector('[data-act="'+action+'"]'),action)
 }
 assert.equal(ui.s.r,r)
})

test('all writing tools keep user-supplied form values as literal text',async()=>{
 const ui=runInFixture()
 ui.sample()
 ui.s.details.company='A & B <Studio>'
 ui.s.details.detail='</textarea><img src="never">'
 for(const tool of ['letter','interview','improve']){
  const text='Job-specific notes for '+tool+' <i>literal</i> & </textarea>\nNotes'
  ui.s.drafts[tool]={text,source:'Edited draft'}
  await ui.action('tool',tool)
  assert.equal(ui.main.querySelector('#dcompany').value,ui.s.details.company)
  assert.equal(ui.main.querySelector('#ddetail').value,ui.s.details.detail)
  assert.equal(ui.main.querySelector('#draft').value,text)
  assert.equal(ui.main.querySelector('img'),null)
  assert.equal(!!ui.main.querySelector('[data-act="practice"]'),tool==='interview')
 }
})

function searchInFixture(field,text){
 const {HTMLInputElement,Event}=dom.window
 const setValue=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set
 setValue.call(field,text)
 field.dispatchEvent(new Event('input',{bubbles:true}))
}

test('job search and stages work together without altering saved records',async()=>{
 const ui=runInFixture()
 ui.sample()
 const jobs=[
  {id:'a',title:'Product designer',company:'Northstar',date:'2026-10-10',stage:'Interview',notes:'Follow up',url:'https://example.org/jobs/1',ver:'v1'},
  {id:'b',title:'QA analyst',company:'Blue Tower',date:'2026-10-14',stage:'Applied',url:'javascript:alert(1)'}
 ]
 ui.s.ver=[{id:'v1'}]
 ui.s.jobs=structuredClone(jobs)
 ui.go('jobs')
 assert.equal(ui.main.querySelectorAll('.record').length,2)
 assert.equal(ui.main.querySelector('.stage').value,'Interview')
 assert.equal(ui.main.querySelectorAll('[data-act="viewV"]').length,1)
 assert.equal(ui.main.querySelector('[data-record="b"] a'),null)
 assert.equal(ui.main.querySelector('.postingTitle').getAttribute('rel'),'noopener noreferrer')
 const search=ui.main.querySelector('#find')
 searchInFixture(search,'north')
 await rendered(ui.main,()=>ui.main.querySelectorAll('.record').length===1)
 assert.equal(ui.s.search,'north')
 await ui.action('filter','Applied')
 assert.match(ui.main.textContent,/No matching jobs/)
 assert.equal(ui.main.querySelector('#find').value,'north')
 await ui.action('allJobs')
 assert.equal(ui.main.querySelectorAll('.record').length,2)
 assert.deepEqual(ui.s.jobs,jobs)
})

test('the condensed tracker retains paste, manual entry and empty-state guidance',async()=>{
 const ui=runInFixture()
 ui.go('jobs')
 const control=selector=>ui.main.querySelector(selector)
 assert.equal(control('#linkHelp').hidden,false)
 assert.ok(control('#linkForm button[type=submit]'))
 assert.equal(control('.jobView select'),null)
 assert.equal(ui.savePosting('https://example.org/jobs/analyst'),true)
 assert.equal(control('#linkHelp').hidden,true)
 assert.equal(control('#linkForm button[type=submit]'),null)
 assert.equal(control('.quickpaste').hidden,false)
 searchInFixture(control('#posting'),'https://example.org/jobs/software-engineer')
 await rendered(ui.main,()=>control('#linkForm button[type=submit]'))
 assert.equal(control('.quickpaste').hidden,true)
 await ui.action('filter','Interview')
 assert.equal(control('#posting').value,'https://example.org/jobs/software-engineer')
 control('#linkForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))
 assert.equal(ui.s.jobs.length,2)
 assert.equal(control('#posting').value,'')
 assert.equal(control('.quickpaste').hidden,false)
})

test('tracker export follows the complete filtered order across pages, edits and board switches',async()=>{
 const ui=runInFixture()
 const query=selector=>ui.main.querySelector(selector)
 const ids=()=>[...ui.main.querySelectorAll('[data-record]')].map(row=>row.dataset.record)
 const exportButton=()=>query('.jobView>.btn')
 ui.s.ver=[{id:'v',name:'Retail copy',r:'Private resume',j:'Private posting',drafts:{}}]
 ui.s.jobs=Array.from({length:10},(_,i)=>({
  id:'j'+i,title:'Role '+i,company:'Studio '+i,score:i,date:'2026-11-05',
  stage:i===9?'Applied':'Saved',notes:i?'Reminder for Monday':'Other',ver:i?'v':''
 }))
 ui.go('jobs')
 const sort=query('.jobView select')
 sort.value='Top score'
 sort.dispatchEvent(new dom.window.Event('change',{bubbles:true}))
 await rendered(ui.main,()=>ids()[0]==='j9')
 searchInFixture(query('#find'),'MoNdAy')
 await rendered(ui.main,()=>query('[data-act="filter"][data-value="All"] b').textContent==='9')
 await ui.action('filter','Saved')
 assert.equal(query('.jobView select').value,'Top score')
 assert.equal(query('#find').value,'MoNdAy')
 assert.deepEqual(ids(),['j8','j7','j6','j5','j4','j3'])
 query('.recordPages button:last-child').click()
 await rendered(ui.main,()=>ids().length===2)
 assert.match(exportButton().getAttribute('aria-label'),/8 jobs/)
 exportButton().click()
 const [file]=ui.downloads
 assert.match(file.name,/^ResumeMatch-jobs-\d{4}-\d{2}-\d{2}\.csv$/)
 assert.match(file.type,/^text\/csv/)
 const text=await file.text()
 assert.doesNotMatch(text,/Reminder|Private|Monday/)
 assert.deepEqual(text.trim().split('\r\n').slice(1).map(row=>row.split(',')[0]),
   [8,7,6,5,4,3,2,1].map(i=>'"Role '+i+'"'))
 assert.deepEqual(ids(),['j2','j1'])
 ui.entry('j1')
 for(const [field,value] of Object.entries({jt:'Renamed',co:'Studio 1',when:'2026-11-05',stage:'Saved',notes:'Monday',currentV:'v',next:'',url:''})){
  ui.nodes.set('#'+field,{value})
 }
 ui.nodes.get('#entry').onsubmit({preventDefault(){}})
 assert.equal(ui.dialog.open,false)
 assert.equal(query('#find').value,'MoNdAy')
 assert.equal(ui.s.filter,'Saved')
 assert.equal(query('.jobView select').value,'Top score')
 assert.deepEqual(ids(),['j2','j1'])
 assert.match(ui.main.textContent,/Renamed/)
 await ui.action('jobView','board')
 searchInFixture(query('#find'),'RETAIL')
 await rendered(ui.main,()=>ui.s.search==='RETAIL')
 assert.equal(query('.jobView select').value,'Top score')
 assert.deepEqual(ids(),['j8','j7','j6','j5','j4','j3','j2','j1','j9'])
 exportButton().click()
 assert.equal((await ui.downloads[1].text()).trim().split('\r\n').length,10)
 searchInFixture(query('#find'),'missing')
 await rendered(ui.main,()=>exportButton().disabled)
 exportButton().click()
 assert.equal(ui.downloads.length,2)
})

test('renaming a saved version preserves its snapshot, and deleting it keeps jobs and notes',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('save')
 submitVersion(ui,'Original')
 const original=structuredClone(ui.s.ver[0])
 await ui.action('trackNoLink')
 const job={...ui.s.jobs[0],notes:'Private note'}
 assert.equal(job.ver,original.id)
 const other={...job,id:'other',ver:'another',title:'Other application'}
 ui.storeData('jobs',[job,other])
 ui.go('history')
 const links=ui.main.querySelector('.saved details')
 assert.equal(links.querySelector('summary').textContent,'1 linked job')
 assert.ok(links.textContent.includes(job.title))
 assert.doesNotMatch(links.textContent,/Private note|Other application/)
 await ui.action('renameV',original.id)
 const input=ui.nodes.get('#dialogBody').querySelector('#versionName')
 assert.equal(input.value,'Original')
 submitVersion(ui,'   ')
 assert.ok(ui.dialog.open)
 submitVersion(ui,'  Design <team>  ')
 assert.equal(ui.dialog.open,false)
 assert.equal(ui.main.querySelector('.saved h3').textContent,'Design <team>')
 ui.readData()
 assert.deepEqual(ui.s.ver,[{...original,name:'Design <team>'}])
 assert.deepEqual(ui.s.jobs,[job,other])
 await ui.action('delV',original.id)
 ui.nodes.get('#dialog [data-act="yes"]').onclick()
 ui.readData()
 assert.equal(ui.s.ver.length,0)
 assert.ok(!ui.s.pref)
 assert.deepEqual(ui.s.jobs,[{...job,ver:''},other])
})

test('a stale version window does not replace edits saved in another window',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('save')
 submitVersion(ui,'First')
 const version=ui.s.ver[0]
 ui.go('history')
 await ui.action('renameV',version.id)
 const slot='rm3:'+ui.s.owner+':ver'
 const newer=JSON.stringify([{...version,name:'From another window'}])
 ui.storage.set(slot,newer)
 submitVersion(ui,'Stale edit')
 const body=ui.nodes.get('#dialogBody')
 await rendered(body,()=>body.querySelector('[role=alert]')?.textContent.includes('Another window'))
 assert.equal(ui.storage.get(slot),newer)
 assert.equal(ui.s.ver[0].name,'First')
 assert.ok(ui.dialog.open)
})

test('large lists limit mounted cards, search all pages, and leave the full board available',async()=>{
 const ui=runInFixture()
 ui.s.ver=Array.from({length:100},(_,i)=>({id:'v'+i,name:'Resume '+i,r,j,drafts:{},details:{},date:'2026-06-01'}))
 ui.s.jobs=ui.s.ver.map(({id,date},i)=>({id:'j'+i,title:'Role '+i,company:'Team '+i,stage:i%2?'Saved':'Applied',date,ver:id}))
 for(const [page,card,selector,label] of [['history','.saved','#findVersion','Resume'],['jobs','.record','#find','Role']]){
  ui.go(page)
  const count=()=>ui.main.querySelectorAll(card).length
  const heading=()=>ui.main.querySelector(card+' h3')?.textContent
  const button=which=>ui.main.querySelector('.recordPages button:'+which+'-child')
  assert.equal(count(),6)
  assert.equal(button('first').disabled,true)
  button('last').click()
  await rendered(ui.main,()=>heading()===label+' 6')
  assert.match(ui.main.textContent,/7–12 of 100/)
  button('first').click()
  await rendered(ui.main,()=>heading()===label+' 0')
  button('last').click()
  await rendered(ui.main,()=>heading()===label+' 6')
  const field=ui.main.querySelector(selector)
  searchInFixture(field,'Team 9')
  await rendered(ui.main,()=>heading()===label+' 9')
  assert.match(ui.main.textContent,/1–6 of 11/)
  button('last').click()
  await rendered(ui.main,()=>count()===5)
  assert.equal(button('last').disabled,true)
  searchInFixture(field,'Role 99')
  await rendered(ui.main,()=>count()===1 && heading()===label+' 99')
  assert.equal(ui.main.querySelector('.recordPages'),null)
  searchInFixture(field,'')
  await rendered(ui.main,()=>count()===6 && heading()===label+' 0')
 }
 await ui.action('filter','Applied')
 assert.match(ui.main.textContent,/1–6 of 50/)
 await ui.action('jobView','board')
 assert.equal(ui.main.querySelectorAll('.boardCard').length,100)
})

test('saved versions search by label, company and role and a new snapshot appears immediately',async()=>{
 const ui=runInFixture()
 ui.sample()
 ui.s.ver=['Spring','Summer'].map((name,i)=>({
  id:'v'+i,date:'2026-06-01',name,score:73,j,r,drafts:{},
  details:i?{company:'Northstar',title:'Product designer'}:{company:'Beacon',title:'QA engineer'}
 }))
 ui.go('history')
 const field=ui.main.querySelector('#findVersion')
 for(const [text,expected] of [['SUMMER','Summer'],['Beacon','Spring'],['designer','Summer']]){
  searchInFixture(field,text)
  await rendered(ui.main,()=>ui.main.querySelectorAll('.saved').length===1 && ui.main.querySelector('.saved h3').textContent===expected)
 }
 searchInFixture(field,'nonexistent')
 await rendered(ui.main,()=>ui.main.textContent.includes('No matching versions'))
 ui.main.querySelector('.empty button').click()
 await rendered(ui.main,()=>ui.main.querySelectorAll('.saved').length===2)
 await ui.action('save')
 submitVersion(ui,'Autumn')
 assert.equal(ui.main.querySelectorAll('.saved').length,3)
 assert.equal(ui.main.querySelector('.saved h3').textContent,'Autumn')
 assert.deepEqual(ui.s.ver.map(v=>v.name),['Autumn','Spring','Summer'])
})

function fillField(ui, selector, value) {
 const field = ui.main.querySelector(selector)
 field.value = value
 field.dispatchEvent(new dom.window.Event('input', {bubbles:true}))
}

function dropResume(ui,file) {
 const drop=new dom.window.Event('drop',{bubbles:true,cancelable:true})
 Object.defineProperty(drop,'dataTransfer',{value:{files:[file]}})
 ui.main.querySelector('.resume').dispatchEvent(drop)
 assert.ok(drop.defaultPrevented)
}

test('React scan accepts text drops, recovers after an invalid file and preserves the job',async t=>{
 const ui=runInFixture()
 dom.window.document.body.append(ui.main)
 t.after(()=>ui.main.remove())
 fillField(ui,'#job',j)
 dropResume(ui,{name:'invalid.doc',size:1})
 await rendered(ui.main,()=>ui.main.querySelector('#rError').textContent.includes('PDF'))
 assert.equal(ui.main.querySelector('[data-act="analyze"]').disabled,false)
 dropResume(ui,{name:'candidate.txt',size:r.length,text:async()=>r})
 await rendered(ui.main,()=>ui.main.querySelector('#resume'))
 assert.equal(ui.main.querySelector('#resume').value,r)
 assert.equal(ui.main.querySelector('#job').value,j)
 assert.equal(ui.main.querySelector('#analyzeLabel').textContent,'Analyze match')
 assert.equal(ui.main.querySelector('.fname').textContent,'candidate.txt')
 await ui.action('analyze')
 assert.equal(ui.s.report.score,report.score)
})

test('slow file and clipboard reads cannot overwrite newer edits or a different view',async t=>{
 let completePaste,completeFile
 const ui=runInFixture(true,false,{readText:()=>new Promise(resolve=>{completePaste=resolve})})
 dom.window.document.body.append(ui.main)
 t.after(()=>ui.main.remove())
 await ui.action('text')
 const file={name:'slow.txt',size:r.length,text:()=>new Promise(resolve=>{completeFile=resolve})}
 const pending=ui.action('paste')
 dropResume(ui,file)
 const button=ui.main.querySelector('[data-act="analyze"]')
 assert.equal(button.disabled,true)
 fillField(ui,'#resume','Keep this draft I just typed for the designer role.')
 fillField(ui,'#job','Keep these requirements which I typed manually.')
 completeFile(r);completePaste(j)
 await pending
 await rendered(ui.main,()=>!button.disabled)
 assert.match(ui.s.r,/Keep this draft/)
 assert.match(ui.s.j,/Keep these requirements/)
 assert.equal(ui.main.querySelector('#resume').value,ui.s.r)
 assert.equal(ui.main.querySelector('#job').value,ui.s.j)
 await ui.action('clearJob')
 assert.equal(ui.main.querySelector('#analyzeLabel').textContent,'Scan resume')
 const leaving=ui.action('paste')
 dropResume(ui,file)
 await ui.action('nav','jobs')
 await ui.action('nav','scan')
 completePaste(j);completeFile(r)
 await leaving
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(ui.s.j,'')
 assert.match(ui.s.r,/Keep this draft/)
})

test('navigation and editor nodes survive live title and company edits', async()=>{
 const ui=runInFixture()
 const nav=ui.nodes.get('#nav')
 const studio=nav.querySelector('[aria-current=page]')
 ui.sample()
 await ui.action('tool','letter')
 const field=ui.main.querySelector('#draft')
 fillField(ui,'#draft','Just a draft')
 field.setSelectionRange(7,12)
 fillField(ui,'#dtitle','Reporting Engineer')
 fillField(ui,'#dcompany','Solstice <Demo> & Co')
 const heading=ui.main.querySelector('#studioContext')
 assert.equal(heading.textContent,'Reporting Engineer · Solstice <Demo> & Co')
 assert.equal(heading.childElementCount,0)
 assert.equal(ui.main.querySelector('#draft'),field)
 assert.equal(field.value.slice(field.selectionStart,field.selectionEnd),'draft')
 assert.equal(ui.main.querySelector('#draftCount').textContent,'3 words')
 assert.equal(ui.main.querySelector('.editor .tag').textContent,'Edited draft')
 await ui.action('nav','history')
 assert.equal(nav.querySelector('[aria-current=page]').dataset.value,'history')
 await ui.action('nav','scan')
 assert.equal(nav.querySelector('[aria-current=page]'),studio)
 assert.equal(ui.main.querySelector('#draft').value,'Just a draft')
})

test('a late clipboard response never saves a job after editing or leaving the form', async()=>{
 let resolve
 const ui=runInFixture(true,false,{readText:()=>new Promise(done=>{resolve=done})})
 ui.go('jobs')
 ui.main.querySelector('.quickpaste').click()
 fillField(ui,'#posting','https://example.org/jobs/typed')
 resolve('https://example.org/jobs/clipboard')
 await new Promise(done=>setImmediate(done))
 assert.equal(ui.s.jobs.length,0)
 const input=ui.main.querySelector('#posting')
 assert.equal(input.value,'https://example.org/jobs/typed')
 input.setSelectionRange(9,12)
 assert.equal(transferTo(input,'paste',{'text/plain':'new'}),false)
 assert.equal(ui.s.jobs.length,0)
 fillField(ui,'#posting','')
 await rendered(ui.main,()=>!ui.main.querySelector('.quickpaste').hidden)
 ui.main.querySelector('.quickpaste').click()
 ui.go('history')
 resolve('https://example.org/jobs/clipboard')
 await new Promise(done=>setImmediate(done))
 assert.equal(ui.s.jobs.length,0)
 assert.equal(ui.s.page,'history')
})

test('tracker reports invalid input, clears the error on typing and permits a corrected URL',async()=>{
 const ui=runInFixture()
 ui.go('jobs')
 const submit=()=>ui.main.querySelector('#linkForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))
 fillField(ui,'#posting','invalid')
 submit()
 await rendered(ui.main,()=>ui.main.querySelector('#linkError').textContent)
 assert.equal(ui.main.querySelector('#posting').getAttribute('aria-invalid'),'true')
 fillField(ui,'#posting','https://example.org/jobs/qa-engineer')
 await rendered(ui.main,()=>!ui.main.querySelector('#linkError').textContent)
 assert.equal(ui.main.querySelector('#posting').getAttribute('aria-invalid'),'false')
 submit()
 assert.equal(ui.s.jobs.length,1)
 assert.equal(ui.main.querySelector('#posting').value,'')
})

test('opening Compare immediately after typing uses the latest score and both sides of skill changes',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const original=ui.s.r
 const draft=original.replaceAll('Figma','Sketch')+'\n• Built SQL dashboards for data visualization and A/B testing, reducing errors by 36%.'
 fillField(ui,'#draft',draft)
 await ui.action('compare')
 const dialog=ui.nodes.get('#dialogBody')
 const revised=scan(draft,j)
 assert.deepEqual([...dialog.querySelectorAll('.compareMeasure strong')].map(n=>n.textContent),[String(revised.ats.score),String(revised.score)])
 assert.match(dialog.textContent,/Newly matched A\/B testing, Data visualization, SQL/)
 assert.match(dialog.textContent,/No longer matched Figma/)
 assert.match(dialog.querySelector('.claimHint').textContent,/36%/)
 const filter=dialog.querySelector('button[aria-pressed]')
 assert.equal(filter.getAttribute('aria-pressed'),'true')
 assert.doesNotMatch(dialog.querySelector('.compareGrid').textContent,/Jordan Lee/)
 assert.match(dialog.querySelector('[aria-label="Original lines"] mark').textContent,/Figma/)
 assert.match(dialog.querySelector('[aria-label="Draft lines"]').textContent,/SQL dashboards/)
 filter.click()
 await rendered(dialog,()=>filter.getAttribute('aria-pressed')==='false')
 assert.match(dialog.querySelector('.compareGrid').textContent,/Jordan Lee/)
 assert.equal(ui.s.r,original)
 assert.equal(ui.draft().text,draft)
 assert.equal(ui.main.querySelector('#draft').value,draft)
 ui.about('help')
 assert.equal(dialog.childElementCount,0)
})

test('Compare avoids stale scores and keeps text literal when the revision is incomplete',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 fillField(ui,'#draft','<img src=x>')
 await ui.action('compare')
 const dialog=ui.nodes.get('#dialogBody')
 assert.equal(dialog.querySelector('.compareMeasures'),null)
 assert.match(dialog.querySelector('[role="status"]').textContent,/Finish the draft/)
 assert.equal(dialog.querySelector('img'),null)
 assert.equal(dialog.querySelector('[aria-label="Draft lines"] mark').textContent.trim(),'<img src=x>')
})

test('an unchanged resume-only scan shows a single estimate and all lines',async()=>{
 const ui=runInFixture()
 ui.s.r=r
 await ui.action('analyze')
 await ui.action('compare')
 const dialog=ui.nodes.get('#dialogBody')
 assert.match(dialog.textContent,/matches your original/)
 assert.doesNotMatch(dialog.textContent,/Job match/)
 assert.equal(dialog.querySelectorAll('.compareMeasure').length,1)
 assert.equal(dialog.querySelector('button[aria-pressed]'),null)
 assert.match(dialog.querySelector('[aria-label="Draft lines"]').textContent,/Jordan Lee/)
})

test('a saved revision shows the scored word count and downloads each document separately',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const edited=r+'\n• Built SQL dashboards for data visualization and A/B testing, reducing errors by 36%.'
 fillField(ui,'#draft',edited)
 await ui.action('save')
 submitVersion(ui,'Revised <example>')
 const originalData=structuredClone(ui.s.ver)
 ui.go('history')
 assert.ok(ui.main.querySelector('.saved small').textContent.endsWith(scan(edited,j).score+'/100 match · 166 words in draft'))
 await ui.action('viewV',ui.s.ver[0].id)
 const slot=ui.nodes.get('#dialogBody')
 assert.equal(slot.querySelector('details[open] .pre').textContent,edited)
 assert.match(slot.textContent,/166 words in draft/)
 const downloads=slot.querySelectorAll('.versionActions button:not([data-act])')
 assert.deepEqual([...downloads].map(el=>el.textContent),['Download draft','Download original'])
 for(const button of downloads)button.click()
 assert.deepEqual(ui.downloads.map(doc=>doc.name),['ResumeMatch-resume-draft.docx','ResumeMatch-resume-original.docx'])
 assert.equal(ui.downloads[0].type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
 assert.equal(await ui.parseFile(ui.downloads[0]),edited)
 assert.equal(await ui.parseFile(ui.downloads[1]),ui.s.ver[0].r)
 assert.deepEqual(ui.s.ver,originalData)
 assert.equal(ui.s.page,'history')
})

test('saved original and incomplete revisions identify which text the score describes',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 await ui.action('save')
 submitVersion(ui,'Original')
 ui.go('history')
 assert.ok(ui.main.querySelector('.saved small').textContent.endsWith(report.score+'/100 match · 152 words'))
 const slot=ui.nodes.get('#dialogBody')
 await ui.action('viewV',ui.s.ver[0].id)
 assert.equal(slot.querySelectorAll('.versionActions button:not([data-act])').length,1)
 assert.match(slot.textContent,/Download resume/)
 assert.doesNotMatch(slot.textContent,/Resume draft/)
 ui.go('studio')
 fillField(ui,'#draft','Short version')
 await ui.action('save')
 submitVersion(ui,'In progress')
 ui.go('history')
 assert.ok(ui.main.querySelector('.saved small').textContent.endsWith(report.score+'/100 match · 152 words in original · Draft incomplete'))
 await ui.action('viewV',ui.s.ver[0].id)
 assert.equal(slot.querySelector('details[open] .pre').textContent,r)
 assert.match(slot.textContent,/Short version/)
})

test('a resume-only version in the tracker shows an ATS estimate rather than a job match',()=>{
 const ui=runInFixture()
 ui.s.ver=[{id:'v1',j:'',r,score:89,date:'2026-01-01',name:'Original'}]
 ui.s.jobs=[{id:'j1',title:'Designer',company:'Example',date:'2026-01-01',stage:'Saved',score:89,ver:'v1'}]
 ui.go('jobs')
 assert.match(ui.main.querySelector('.jobhead').textContent,/89\/100 ATS estimate/)
 assert.doesNotMatch(ui.main.querySelector('.jobhead').textContent,/% match/)
})

test('JSON download includes saved versions and jobs without unsaved text or account state',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('save')
 submitVersion(ui,'Saved résumé')
 await ui.action('trackNoLink')
 ui.s.r='Temporary unsaved edits'
 await ui.action('backup')
 const [file]=ui.downloads
 assert.equal(file.type,'application/json')
 assert.match(file.name,/^ResumeMatch-\d{4}-\d{2}-\d{2}\.json$/)
 const data=JSON.parse(await file.text())
 assert.equal(data.versions.length,1)
 assert.equal(data.jobs.length,1)
 assert.equal(data.versions[0].r,r)
 assert.deepEqual(data,JSON.parse(JSON.stringify({versions:ui.s.ver,jobs:ui.s.jobs})))
})

test('the actual JSON export restores after review, keeping the current scan and newer edits',async()=>{
 const old=runInFixture()
 old.sample()
 await old.action('save');submitVersion(old,'Archived version')
 await old.action('trackNoLink');await old.action('backup')
 const ui=runInFixture()
 await new Promise(setImmediate)
 ui.sample()
 ui.s.r='Work in progress'
 await ui.action('security')
 const picker=ui.nodes.get('#backupFile')
 picker.files=old.downloads
 await picker.onchange()
 assert.match(ui.dialog.innerHTML,/Restore 2 records/,ui.nodes.get('#securityStatus').textContent)
 assert.equal(ui.s.jobs.length+ui.s.ver.length,0)
 await ui.nodes.get('#applyRestore').onclick()
 assert.equal(ui.s.r,'Work in progress')
 assert.equal(ui.s.ver[0].name,'Archived version')
 assert.equal(ui.s.jobs.length,1)
 ui.readData()
 assert.deepEqual(ui.s.ver,old.s.ver)
 assert.deepEqual(ui.s.jobs,old.s.jobs)
 await ui.action('security')
 await picker.onchange()
 assert.match(ui.dialog.innerHTML,/no new records/)
})

test('restoring stays bound to its preview and a rejected account write leaves the workspace unchanged',async()=>{
 const ui=runInFixture()
 await new Promise(setImmediate)
 ui.sample();await ui.action('save');submitVersion(ui,'Imported')
 await ui.action('backup')
 const owner={kind:'cloud',id:'owner',initial:{ver:[],jobs:[]},save:async()=>{throw Error('conflict')}}
 ui.startWorkspace(owner)
 await ui.action('security')
 const picker=ui.nodes.get('#backupFile')
 await ui.previewBackup(ui.downloads[0],picker)
 assert.match(ui.dialog.innerHTML,/Review backup[\s\S]*Firebase/,ui.nodes.get('#securityStatus').textContent)
 const apply=ui.nodes.get('#applyRestore')
 await apply.onclick()
 assert.equal(ui.s.ver.length,0)
 assert.match(ui.nodes.get('#restoreStatus').textContent,/Restore failed/)
 assert.equal(owner.dirty,false)
 const next={kind:'cloud',id:'other',initial:{ver:[],jobs:[]},save:async()=>assert.fail('wrong account')}
 ui.startWorkspace(next)
 await apply.onclick()
 assert.equal(ui.s.ver.length,0)
})

test('restoring to a device preserves its name and queues overlapping edits', async()=>{
 const ui=runInFixture()
 const snapshots=[]
 let finish
 const first = new Promise(resolve=>{finish=resolve})
 const owner={kind:'device',id:'dev',initial:{ver:[],jobs:[],displayName:'Casey'},
   save:async data=>{snapshots.push(data);if(snapshots.length===1)await first}}
 ui.startWorkspace(owner)
 const imported={id:'import',company:'Sample',title:'Analyst',stage:'Applied',date:'2026-01-01'}
 const saving=ui.saveRestoredRecords(owner,{jobs:[imported],ver:[]})
 assert.equal(ui.s.jobs.length,0)
 ui.storeData('jobs',[{...imported,id:'edit'}])
 finish()
 await saving; await owner.writing
 assert.equal(snapshots.length,2)
 assert.deepEqual(snapshots.at(-1).jobs.map(x=>x.id),['edit','import'])
 assert.equal(snapshots[0].displayName,'Casey')
})

test('sample match reflects the public score breakdown and weighted priorities',()=>{
 const skills=report.reqSkills
 assert.equal(skills.length,12)
 assert.equal(skills.filter(x=>x.hit).length,8)
 assert.equal(skills.filter(x=>x.priority==='Preferred').length,1)
 assert.equal(skills.find(x=>x.label==='SQL').priority,'Preferred')
 assert.equal(skills.filter(x=>x.priority==='Required').length,5)
 assert.deepEqual(report.metrics,[['Skills',64,45],['Relevant experience',67,30],['Keywords',78,15],['Formatting',100,10]])
 assert.equal(report.score,71)
 assert.equal(report.evidence.find(x=>x.duration).duration.months,48)
})

test('priority filters, role signals and qualification details are available in Match Studio',async()=>{
 const ui=runInFixture()
 ui.s.r='Junior Data Analyst\nBuilt SQL reports for 20 stores.\nSkills: Python\nI have no experience with Tableau.'
 ui.s.j='Senior Data Analyst\nMinimum qualifications\n3+ years of SQL experience\nPython\nPreferred qualifications\nTableau'
 await ui.action('analyze')
 const host=ui.main.querySelector('#matchReport')
 assert.match(host.querySelector('.roleLevel').textContent,/Senior role.*Junior Data Analyst/)
 assert.match(host.querySelector('.timeCheck').textContent,/3 years requested.*No matching duration/)
 const buttons=[...host.querySelectorAll('.evidenceFilters button')]
 const required=buttons.find(b=>b.textContent.startsWith('Required'))
 const preferred=buttons.find(b=>b.textContent.startsWith('Preferred'))
 required.click()
 await rendered(host,()=>required.getAttribute('aria-pressed')==='true')
 assert.equal(host.querySelectorAll('.requirement').length,2)
 assert.doesNotMatch(host.querySelector('.evidence').textContent,/Tableau/)
 preferred.click()
 await rendered(host,()=>preferred.getAttribute('aria-pressed')==='true')
 assert.equal(host.querySelectorAll('.requirement').length,1)
 assert.match(host.querySelector('.requirement summary').textContent,/Tableau/)
 assert.equal(required.getAttribute('aria-pressed'),'false')
 ui.chooseTab(1)
 assert.match(host.textContent,/Shown in useSQL/)
 assert.match(host.textContent,/Listed onlyPython/)
 const skill=[...host.querySelectorAll('button.chip')].find(x=>x.textContent==='Python')
 skill.click()
 await rendered(host,()=>host.querySelector('#skillEvidence'))
 assert.match(host.querySelector('#skillEvidence').textContent,/Python · Required.*Skills: Python/)
 assert.match(host.querySelector('#skillEvidence').textContent,/Show in draft/)
})

test('a draft that demonstrates an existing skill gets a distinct comparison note',async()=>{
 const ui=runInFixture()
 ui.s.r='Rae Carter\nSkills: Excel, SQL and Python\nExperience\nMaintained sales records for six stores.'
 ui.s.j='Data analyst\nRequired skills\nSQL and Excel\nPreferred\nPython'
 await ui.action('analyze')
 await ui.action('tool','rewrite')
 const revised=ui.s.r+'\n• Built Excel reports for six stores.'
 fillField(ui,'#draft',revised)
 await ui.action('compare')
 const dialog=ui.nodes.get('#dialogBody')
 assert.match(dialog.textContent,/Now shown in use Excel/)
 assert.doesNotMatch(dialog.textContent,/Newly matched Excel/)
 assert.equal(ui.main.querySelector('#draft').value,revised)
})

test('moving a job card changes just its stage, persists on reload and updates the dashboard',async()=>{
 const ui=runInFixture()
 const job={id:'test',title:'Developer',stage:'Applied',company:'Example',date:'2026-03-01',notes:'Call back',ver:'saved'}
 ui.s.jobs=[job]
 await ui.action('board')
 const query=selector=>ui.main.querySelector(selector)
 const data={types:[],setData(type){this.types.push(type)},getData(){return ''}}
 function drag(element,type){
   const event=new dom.window.Event(type,{bubbles:true,cancelable:true})
   event.dataTransfer=data
   element.dispatchEvent(event)
   return event.defaultPrevented
 }
 drag(query('.boardCard'),'dragstart')
 const lane=query('.lane[aria-label="Interview"]')
 assert.ok(drag(lane,'dragover'))
 assert.ok(drag(lane,'drop'))
 ui.s.jobs=[]
 ui.readData()
 assert.deepEqual(ui.s.jobs,[{...job,stage:'Interview'}])
 assert.ok(query('.lane[aria-label="Interview"] .boardCard'))
 drag(query('.lane[aria-label="Offer"]'),'drop')
 assert.equal(ui.s.jobs[0].stage,'Interview')
 await ui.action('nav','dashboard')
 assert.match(query('.overview').textContent,/100%/)
 await ui.action('dashboardStage','Interview')
 assert.equal(query('.stage').value,'Interview')
})
test('live changes follow the latest draft and leave the native editor mounted', async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const editor=ui.main.querySelector('#draft')
 ui.main.querySelector('.feedback .toggleGroup button:last-child').click()
 await rendered(ui.main,()=>ui.main.querySelector('.liveComparison'))
 editor.value+='\nI built SQL reports and saved 47 hours.'
 editor.dispatchEvent(new dom.window.Event('input',{bubbles:true}))
 assert.equal(ui.main.querySelector('.liveComparison'),null)
 await ui.action('reviewDraft')
 assert.equal(ui.main.querySelector('#draft'),editor)
 assert.match(ui.main.querySelector('.liveComparison').textContent,/Newly matched SQL/)
 assert.match(ui.main.querySelector('.liveComparison mark').textContent,/47 hours/)
})

test('the calendar controls download one chosen follow-up or every open follow-up including rows below the dashboard limit',async()=>{
 const ui=runInFixture()
 ui.s.jobs=Array.from({length:7},(_,n)=>({
   title:'Support '+n,id:'job'+n,date:'2026-12-01',next:'2027-01-0'+(n+1),
   company:'Example',notes:'Private notes',stage:n===6?'Closed':'Applied'
 }))
 ui.go('jobs')
 const single=ui.main.querySelector('[data-act="calendar"][data-value="job3"]')
 assert.ok(single)
 assert.equal(ui.main.querySelector('[data-act="calendar"][data-value="job6"]'),null)
 await ui.action(single.dataset.act,single.dataset.value)
 ui.go('dashboard')
 const all=ui.main.querySelector('[data-act="calendar"]')
 assert.match(all.textContent,/Export all follow-ups \(6\)/)
 await ui.action(all.dataset.act)
 const [one,many]=ui.downloads
 assert.match(one.type,/^text\/calendar/)
 assert.match(one.name,/\.ics$/)
 const text=await one.text()
 assert.match(text,/Support 3/)
 assert.doesNotMatch(text,/Support 0|Private notes/)
 assert.equal((await many.text()).split('BEGIN:VEVENT').length-1,6)
})

test('draft history survives tool changes, restores live scores and stays out of snapshots',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const original=ui.draft().text
 const edited=original+'\n• Built SQL dashboards with customer support data.'
 fillField(ui,'#draft',edited)
 await ui.action('reviewDraft')
 assert.equal(ui.main.querySelector('[data-act="undoDraft"]').disabled,false)
 fillField(ui,'#draft','unfinished')
 await ui.action('undoDraft')
 assert.equal(ui.main.querySelector('#draft').value,edited)
 assert.match(ui.main.querySelector('#reviewState').textContent,new RegExp(scan(edited,j).ats.score+'/100'))
 await ui.action('tool','letter')
 const letter=ui.draft().text
 fillField(ui,'#draft','My new letter.')
 await ui.action('undoDraft')
 assert.equal(ui.draft().text,letter)
 await ui.action('tool','rewrite')
 await ui.action('undoDraft')
 assert.equal(ui.draft().text,original)
 await ui.action('redoDraft')
 assert.equal(ui.draft().text,edited)
 await ui.action('save')
 submitVersion(ui,'Revised sample')
 assert.deepEqual(Object.keys(ui.s.ver[0].drafts.rewrite).sort(),['source','text'])
 await ui.action('tool','letter')
 await ui.action('redoDraft')
 assert.equal(ui.draft().text,'My new letter.')
 await ui.action('tool','rewrite')
 fillField(ui,'#draft',original+' new branch')
 assert.equal(ui.main.querySelector('[data-act="redoDraft"]').disabled,true)
 await ui.action('redoDraft')
 assert.equal(ui.draft().text,original+' new branch')
 ui.sample()
 await ui.action('tool','rewrite')
 assert.equal(ui.main.querySelector('[data-act="undoDraft"]').disabled,true)
})

test('version comparison uses one shared posting, supports swapping, and never changes the active scan',async()=>{
 const ui=runInFixture()
 ui.sample()
 const posted='Required skills\nPython and SQL. Build reporting dashboards for online orders.'
 const revised=r+'\n• Developed Python and SQL data reporting for monthly sales.'
 const version=(name,job,text)=>({id:name,name,r,j:job,date:'2026-01-01',drafts:{rewrite:{text,source:'Edited draft'}},score:2})
 ui.s.ver=[version('Data',posted,revised),version('Design',j,'incomplete')]
 const saved=structuredClone(ui.s.ver)
 await ui.action('nav','history')
 assert.ok(ui.main.querySelector('[data-act="compareVersions"]'))
 await ui.action('compareVersions')
 const modal=ui.nodes.get('#dialogBody')
 const scores=()=>[...modal.querySelectorAll('.compareMeasure strong')].map(el=>Number(el.textContent))
 const settle=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate)}
 await settle()
 assert.match(modal.textContent,/Draft incomplete, using original/)
 assert.deepEqual(scores(),[scan(revised,posted).ats.score,scan(revised,posted).score])
 assert.match(modal.querySelector('.skillChanges').textContent,/SQL/)
 const select=async(index,value)=>{
    const el=modal.querySelectorAll('select')[index]
    el.value=String(value)
    el.dispatchEvent(new dom.window.Event('change',{bubbles:true}))
    await settle()
 }
 await select(2,1)
 assert.deepEqual(scores(),[scan(revised,j).ats.score,scan(revised,j).score])
 modal.querySelector('.versionCompare>.row button').click()
 await settle()
 assert.deepEqual(scores(),[report.ats.score,report.score])
 await select(2,-1)
 assert.deepEqual(scores(),[scan(r,'').ats.score])
 await select(0,2)
 assert.match(modal.textContent,/Both resumes have the same text/)
 assert.deepEqual(ui.s.ver,saved)
 assert.equal(ui.s.r,r)
 assert.equal(ui.s.j,j)
 assert.equal(ui.s.report.score,report.score)
})

test('a single saved version is the baseline for the current draft, even with different postings',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','rewrite')
 const revised=r+'\n• Created SQL dashboards for customer support.'
 fillField(ui,'#draft',revised)
 ui.s.ver=[{id:'one',name:'Saved design',r,j:'Write clear reports and make customer calls.',date:'2026-01-01',drafts:{}}]
 await ui.action('nav','history')
 await ui.action('compareVersions')
 const modal=ui.nodes.get('#dialogBody')
 for(let i=0;i<4;i++) await new Promise(setImmediate)
 const [a,b,target]=modal.querySelectorAll('select')
 assert.match(a.selectedOptions[0].textContent,/Saved design/)
 assert.match(b.selectedOptions[0].textContent,/Current scan/)
 assert.match(target.selectedOptions[0].textContent,/Current scan/)
 assert.match(modal.querySelector('.skillChanges').textContent,/Newly matched.*SQL/)
 assert.deepEqual([...modal.querySelectorAll('.compareMeasure strong')].map(n=>Number(n.textContent)),
   [scan(revised,j).ats.score,scan(revised,j).score])
})

function warnsOnExit(ui) {
 const event=new dom.window.Event('beforeunload',{cancelable:true})
 ui.events['window-beforeunload'](event)
 return event.defaultPrevented
}

test('unsaved edits use independent reversible checkpoints and never silently persist',async()=>{
 const ui=runInFixture()
 assert.equal(warnsOnExit(ui),false)
 ui.sample()
 await ui.action('tool','rewrite')
 assert.equal(warnsOnExit(ui),false)
 const original=ui.draft().text
 const saved=original+'\nImproved accessibility with usability tests.'
 fillField(ui,'#draft',saved)
 assert.equal(warnsOnExit(ui),true)
 assert.match(ui.main.textContent,/Unsaved edits/)
 await ui.action('tool','letter')
 const letter=ui.draft().text
 assert.equal(warnsOnExit(ui),true)
 assert.equal(ui.main.querySelector('[data-act=revertDraft]'),null)
 fillField(ui,'#draft','An unsaved note')
 await ui.action('revertDraft')
 assert.equal(ui.draft().text,letter)
 assert.equal(warnsOnExit(ui),true)
 assert.equal(ui.s.ver.length,0)
 assert.ok(![...ui.storage.values()].join('').includes('unsaved note'))
 await ui.action('tool','rewrite')
 await ui.action('save')
 submitVersion(ui,'A named checkpoint')
 assert.equal(warnsOnExit(ui),false)
 assert.equal(ui.main.querySelector('[data-act=revertDraft]'),null)
 for(let i=0;i<30;i++)fillField(ui,'#draft','Revision '+i)
 await ui.action('revertDraft')
 assert.equal(ui.draft().text,saved)
 assert.equal(warnsOnExit(ui),false)
 await ui.action('undoDraft')
 assert.equal(ui.draft().text,'Revision 29')
 assert.equal(warnsOnExit(ui),true)
 await ui.action('redoDraft')
 assert.equal(warnsOnExit(ui),false)
 await ui.action('tool','letter')
 fillField(ui,'#ddetail','I enjoy helping customers.')
 assert.equal(warnsOnExit(ui),true)
 fillField(ui,'#ddetail','')
 assert.equal(warnsOnExit(ui),false)
 await ui.action('reset')
 ui.nodes.get('#dialog [data-act="yes"]').onclick()
 assert.equal(warnsOnExit(ui),false)
 await ui.action('text')
 fillField(ui,'#resume','My new resume')
 assert.equal(warnsOnExit(ui),true)
 fillField(ui,'#resume','')
 assert.equal(warnsOnExit(ui),false)
})

test('failed saves keep the previous draft checkpoint and exit warning',async()=>{
 const ui=runInFixture()
 ui.sample()
 await ui.action('tool','letter')
 const initial=ui.draft().text
 fillField(ui,'#draft','This revision is not saved')
 ui.storage.set=()=>{throw Error('quota')}
 await ui.action('save')
 submitVersion(ui,'Failed save')
 assert.equal(warnsOnExit(ui),true)
 assert.equal(ui.s.ver.length,0)
 ui.dialog.close()
 await ui.action('revertDraft')
 assert.equal(ui.draft().text,initial)
 assert.equal(warnsOnExit(ui),false)
})

test('closing a follow-up preserves the application and a stale undo cannot overwrite another change',()=>{
 const ui=runInFixture()
 const job={id:'a',date:'2026-12-20',stage:'Interview',title:'QA intern',company:'Test',next:'2027-01-03',notes:'Private',ver:'v'}
 const closed={...job,id:'b',stage:'Closed'}
 ui.s.jobs=[job,closed]
 ui.go('dashboard')
 assert.match(ui.main.querySelector('[data-act=schedule]').textContent,/Manage all \(1\)/)
 assert.equal(ui.changeFollowUp(closed,''),undefined)
 const [updated]=ui.changeFollowUp(job,'2027-01-06')
 assert.equal(ui.changeFollowUp(job,''),undefined)
 assert.deepEqual(updated,{...job,next:'2027-01-06'})
 const [done]=ui.changeFollowUp(updated,'')
 assert.equal(ui.main.querySelector('[data-act=schedule]'),null)
 assert.deepEqual(done,{...job,next:''})
 ui.readData()
 assert.deepEqual(ui.s.jobs,[done,closed])
 ui.go('jobs')
 assert.doesNotMatch(ui.main.querySelector('[data-record="b"]').textContent,/Follow up/)
 ui.s.board=true
 ui.go('jobs')
 assert.doesNotMatch(ui.main.querySelector('[data-record="b"]').textContent,/Follow up/)
 ui.storage.set=()=>{throw Error('quota')}
 assert.equal(ui.changeFollowUp(ui.s.jobs[0],job.next),undefined)
 assert.equal(ui.s.jobs[0].next,'')
})

test('application ZIP includes only the chosen resume and cover letter from the correct snapshot',async()=>{
 const ui=runInFixture()
 const slot=ui.nodes.get('#dialogBody')
 ui.sample()
 await ui.action('readiness')
 assert.equal(slot.querySelector('.applicationDownload'),null)
 ui.dialog.close()
 await ui.action('tool','rewrite')
 const edited=r+'\nMaintained a reporting tool for 25 users.'
 fillField(ui,'#draft',edited)
 await ui.action('tool','letter')
 const letter='Dear Northstar team,\nI built a reporting tool for 25 users.\nJordan Lee'
 fillField(ui,'#draft',letter)
 ui.s.drafts.interview={text:'private answer',source:'Edited draft'}
 await ui.action('readiness')
 const download=()=>slot.querySelector('.applicationDownload button').click()
 download()
 ui.dialog.close()
 await ui.action('save')
 submitVersion(ui,'Snapshot')
 fillField(ui,'#draft','This unsaved change is private.')
 ui.go('history')
 await ui.action('viewV',ui.s.ver[0].id)
 download()
 const select=slot.querySelector('.applicationDownload select')
 select.value='original'
 select.dispatchEvent(new dom.window.Event('change',{bubbles:true}))
 download()
 assert.equal(ui.downloads.length,3)
 for(const [index,file] of ui.downloads.entries()){
   assert.equal(file.name,'ResumeMatch-Application.zip')
   assert.equal(file.type,'application/zip')
   const bytes=Buffer.from(await file.arrayBuffer())
   const names=[]
   let offset=0
   while(bytes.readUInt32LE(offset)===0x04034b50){
     const length=bytes.readUInt32LE(offset+18)
     const end=offset+30+bytes.readUInt16LE(offset+26)
     const name=bytes.toString('utf8',offset+30,end)
     names.push(name)
     const start=end+bytes.readUInt16LE(offset+28)
     const doc=new File([bytes.subarray(start,start+length)],name)
     assert.equal(await ui.parseFile(doc),name==='Cover Letter.docx'?letter:index===2?r:edited)
     offset=start+length
   }
   assert.equal(bytes.readUInt32LE(offset),0x02014b50)
   assert.deepEqual(names,['Resume.docx','Cover Letter.docx'])
   assert.equal(bytes.readUInt16LE(bytes.length-12),2)
   assert.doesNotMatch(bytes.toString(),/private answer|unsaved change|Required qualifications/)
 }
})
