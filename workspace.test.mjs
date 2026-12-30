import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {pipeline,moveJob,calendarDay} from './src/pipeline.mts'
import {readBackup} from './src/backup.mts'
import {composeResume,layouts} from './src/builder.mts'
import {interviewPrompts,followUp} from './src/interview.mts'
import {scan,answerFeedback} from './src/engine.mts'

const job = {id:'a',date:'2026-03-01',title:'Designer',company:'Example',stage:'Saved',notes:'Keep this',next:'2026-03-21'}
test('the rate excludes leads and unknown outcomes, and counts offers as interviews',()=>{
  assert.equal(pipeline([job,{...job,stage:'Closed'}]).rate,null)
  const jobs=['Applied','Applied','Interview','Offer','Saved','Closed'].map(stage=>({...job,stage}))
  const stats=pipeline(jobs)
  assert.deepEqual([stats.applications, stats.interviews, stats.offers, stats.rate],[4,2,1,50])
  assert.equal(stats.counts.get('Applied'),2)
})
test('closed applications preserve interview history in backups and can be corrected',async()=>{
  const closed=moveJob(moveJob(job,'Interview'),'Closed')
  const backup=await readBackup(new Blob([JSON.stringify({versions:[],jobs:[closed]})]))
  assert.equal(pipeline(backup.jobs).rate,100)
  assert.equal(pipeline(backup.jobs).follow.length,0)
  assert.equal(moveJob(closed,'Applied').closedFrom,undefined)
  assert.equal(moveJob(closed,'invalid'),closed)
  assert.equal(job.stage,'Saved')
  await assert.rejects(readBackup(new Blob([JSON.stringify({versions:[],jobs:[{...closed,closedFrom:42}]})])),/invalid-data/)
})
test('follow-ups sort by date without moving saved records or including closed ones',()=>{
  const earlier={...job,id:'b',next:'2026-03-02'}
  const jobs=[job,earlier,{...job,stage:'Closed'},{...job,next:'invalid'},{...job,next:'2026-02-29'}]
  assert.deepEqual(pipeline(jobs).follow,[earlier,job])
  assert.equal(jobs[0],job)
})
test('resume templates preserve all entered text, omit empty headings and reorder sections',()=>{
  const fields={name:'Jordan',contact:'',experience:'Built a website',education:'Degree',projects:'',summary:' ',skills:'CSS',certifications:''}
  for (const [layout,first] of Object.entries({Professional:'EXPERIENCE',Student:'EDUCATION','Skills first':'SKILLS',Projects:'SKILLS',Executive:'EXPERIENCE'})){
    const text=composeResume(fields,layout)
    assert.equal(text.split('\n')[2],first)
    assert.deepEqual(text.split('\n\n').slice(1).sort(),['EDUCATION\nDegree','EXPERIENCE\nBuilt a website','SKILLS\nCSS'])
  }
  assert.equal(Object.keys(layouts).length,5)
})
test('interviews prioritize requirements and ask about missing skills without inventing experience',()=>{
  const report=scan('I designed accessible mobile pages and built forms in HTML.','Product Designer\nPreferred: Python\nRequired: SQL')
  const prompts=interviewPrompts(report.evidence,[],'Designer','Example')
  assert.match(prompts[0].question,/approach SQL/i)
  assert.match(prompts[0].focus,/Designer at Example/)
  assert.equal(interviewPrompts([],['Built reports'],'','').length,3)
  assert.match(followUp(answerFeedback('SQL','I built SQL reports.')),/changed/)
  assert.match(followUp(answerFeedback('SQL','I built SQL reports and reduced delays.')),/differently/)
})
test('install icons match their manifest sizes and scope is relative to the site',()=>{
  const manifest=JSON.parse(readFileSync('manifest.webmanifest'))
  assert.equal(manifest.scope,'./')
  assert.equal(manifest.start_url,'./')
  for (const icon of manifest.icons){
    const png=readFileSync(icon.src)
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes)
  }
})
test('offline shell caches only public files and ignores account and unrelated requests',async()=>{
  const scope='https://example.com/ResumeMatch/'
  const handlers={},deleted=[]
  let requests=[]
  const self={registration:{scope},addEventListener:(k,f)=>handlers[k]=f,clients:{claim(){}},skipWaiting(){}}
  const cache={addAll:list=>{requests=list},match:key=>key}
  const caches={open:async()=>cache,keys:async()=>['unrelated','resumematch-public:/ResumeMatch/:old'],delete:k=>deleted.push(k)}
  runInNewContext(readFileSync('sw.js','utf8'),{self,caches,URL,Request,fetch:async()=>{throw Error('offline')}})
  for(const action of ['install','activate']){
    let task
    handlers[action]({waitUntil:p=>task=p})
    await task
  }
  assert.deepEqual(deleted,['resumematch-public:/ResumeMatch/:old'])
  assert.deepEqual(Array.from(requests,r=>r.url),['','manifest.webmanifest','icon-192.png','icon-512.png','pdf-reader.json','career-tools.json'].map(x=>scope+x))
  assert.ok(requests.every(r=>r.credentials==='omit'))
  const {integrity}=requests.at(-2)
  assert.match(integrity,/^sha256-/)
  const get=(url,method='GET',mode='navigate',integrity='')=>{
    let reply
    handlers.fetch({request:{url,method,mode,integrity},respondWith:p=>reply=p})
    return reply
  }
  assert.equal(await get(scope+'index.html'),scope)
  const tools=scope+'career-tools.json'
  const toolsPin=requests.at(-1).integrity
  assert.match(toolsPin,/^sha256-/)
  assert.equal(await get(tools,'GET','same-origin',toolsPin),tools)
  assert.equal(get(tools,'GET','same-origin',integrity),undefined)
  const reader=scope+'pdf-reader.json'
  assert.equal(await get(reader,'GET','same-origin',integrity),reader)
  assert.equal(get(reader,'GET','same-origin','old-digest'),undefined)
  assert.equal(get(reader+'?other','GET','same-origin',integrity),undefined)
  assert.equal(get(scope+'firebase.web.json'),undefined)
  assert.equal(get(scope+'api/account'),undefined)
  assert.equal(get(scope,'POST'),undefined)
  assert.equal(get(scope,'GET','cors'),undefined)
  assert.equal(get('https://example.com/'),undefined)
  assert.equal(get('https://other.example/ResumeMatch/'),undefined)
})

test('follow-up dates keep local day boundaries and reject invalid dates',()=>{
  assert.equal(calendarDay('2026-02-29'),'')
  assert.equal(calendarDay('2028-02-29',1),'2028-03-01')
  assert.equal(calendarDay('2026-12-31',1),'2027-01-01')
  assert.equal(calendarDay('2026-03-08',1),'2026-03-09')
  assert.equal(calendarDay('2026-11-01',1),'2026-11-02')
  assert.equal(calendarDay('2026-12-31T00:00:00'),'')
})
