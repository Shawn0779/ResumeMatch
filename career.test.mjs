import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {JSDOM} from 'jsdom'
import * as schedule from './src/pipeline.mts'
import * as React from 'react'
import {mountFixture} from './scripts/react-fixture.mjs'
import {flushSync} from 'react-dom'
import {scan,claims} from './src/engine.mts'
import {transferPairs} from './src/bullet-review.mts'
import {pairs,rank,start,validate,followUp,totals} from './src/career.mts'

const transferable=(resume,job)=>transferPairs(resume,job,claims).map(({label,line})=>({label,line}))
const resume = 'Jordan Lee\nEXPERIENCE\nTrained 14 sales associates to resolve customer requests.\nSKILLS\nSQL, Excel, Tableau'
const posting = 'Sales Analyst at Example\nRequired qualifications\nAnalyze sales data with SQL and Excel and train the team.'
const second = 'Product Designer at Studio\nBuild accessible Figma prototypes and run usability testing.'
function example() {
  const data = start({text:resume},{text:posting})
  data.jobs[1]={text:second}
  data.resumes[1]={text:'Built and tested mobile Figma prototypes for retail sites.'}
  return data
}

test('both modes pair exactly one common input and validate only the visible entries',()=>{
  const data = example()
  data.resumes[1]={text:''}
  assert.equal(validate(data),'')
  assert.deepEqual(pairs(data).map(x=>x.resume.text),[resume,resume])
  data.mode='resumes'
  assert.match(validate(data),/Resume 2 needs/)
  data.resumes[1]={text:resume.replaceAll('\n',' ')}
  assert.match(validate(data),/duplicates/)
  data.resumes[1]={text:second}
  assert.ok(pairs(data).every(pair=>pair.job.text===posting))
  data.jobs[0]={text:posting.repeat(500)}
  assert.match(validate(data),/22,000/)
  data.jobs[0]={text:posting}
  data.resumes[1]={text:'x'.repeat(40001)}
  assert.match(validate(data),/40,000/)
})

test('ranks preserve ties and point loss uses only active metric weights',()=>{
  const report = scan(resume,posting)
  const other = scan(resume,second)
  const rows = [other,report,report].map(report=>({report,corrections:[]}))
  const ranked = rank(rows)
  assert.deepEqual(ranked.map(r=>r.index),[1,2,0])
  for(const row of ranked) {
    const lost = row.breakdown.reduce((a,item)=>a+item.lost,0)
    assert.ok(Math.abs(100-lost-row.report.score)<=.501)
  }
  const hit = report.reqSkills.findIndex(s=>s.hit)
  assert.ok(hit>=0)
  rows[1].corrections=[hit]
  const revised = rank(rows)
  assert.equal(revised[0].index,2)
  const review = revised.find(row=>row.index===1)
  assert.ok(review.score<report.score)
  assert.equal(report.reqSkills[hit].hit,true)
  assert.deepEqual(review.breakdown.filter(x=>x.label!=='Skills'), ranked[0].breakdown.filter(x=>x.label!=='Skills'))
})

test('transferable prompts require an example and a corresponding request',()=>{
  assert.deepEqual(transferable(resume,'Coach and mentor new team members.'),
    [{label:'Coaching',line:'Trained 14 sales associates to resolve customer requests.'}])
  assert.deepEqual(transferable(resume,second),[])
  assert.deepEqual(transferable('Coaching and leadership skills','Coach the team'),[])
})

test('offers keep recurring and one-time compensation separate, accepting cents and empty optionals',()=>{
  const offer={base:'52000',bonus:'650.75',signing:'2400',cost:'220.05',days:'15'}
  assert.deepEqual(totals(offer),{ongoing:50010.15,first:52410.15})
  assert.deepEqual(totals({base:'0',bonus:'',signing:'',cost:'',days:''}),{ongoing:0,first:0})
  for (const changes of [{base:''},{days:'367'},{days:'6.5'},{cost:'-50'},{bonus:'1e9'},{signing:'3.005'}]) {
    assert.equal(totals({...offer,...changes}),null)
  }
})

test('follow-ups use only the chosen role, employer and display name',()=>{
  const job={title:'Specialist',company:'Sample Co',notes:'Private text',url:'https://example.org'}
  for(const [kind,phrase] of ['hiring timeline','[topic]','[question]'].entries()){
    const text=followUp(job,'Jordan',kind)
    assert.ok(text.includes('Specialist at Sample Co') && text.includes(phrase))
    assert.ok(text.endsWith('Jordan'))
    assert.doesNotMatch(text,/Private text|example.org/)
  }
})

test('offline tools load without a network, rank, preserve evidence, confirm replacements and cancel pending scans',async t=>{
  const source=path=>JSON.parse(readFileSync(path,'utf8').match(/id="careerTools">(.+?)<\/script>/)[1])
  const code=JSON.parse(readFileSync('career-tools.json','utf8'))
  assert.equal(code,source('standalone/ResumeMatch.html'))
  const {createTools}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
  const Career=createTools(React,claims,schedule)
  const {window}=new JSDOM('<html><body><div id="root"></div></body></html>',{pretendToBeVisual:true})
  const root=window.document.querySelector('#root')
  const ui=mountFixture(t,root)
  const cache={}
  const opened=[]
  let stopped=0
  const props={
    mode:'lab',cache,resume:'',job:'',demoResume:resume+' <img src=x>',demoJob:posting,
    versions:[],jobs:[],replacing:true,slider:()=>({sync(){},dispose(){}}),
    compare:(r,j,done)=>done(scan(r,j)),open:(...args)=>opened.push(args),stop:()=>stopped++
  }
  const render=()=>flushSync(()=>ui.render(React.createElement(Career,props)))
  const click=label=>flushSync(()=>{
    const button=Array.from(root.querySelectorAll('button')).find(b=>b.textContent===label)
    assert.ok(button,label)
    button.click()
  })
  render()
  click('Rank jobs')
  assert.match(root.querySelector('[role=status]').textContent,/Resume needs/)
  click('Try an example')
  click('Rank jobs')
  assert.equal(cache.results.length,2)
  assert.ok(root.querySelector('mark'))
  assert.equal(root.querySelector('img'),null)
  const original=cache.results[0].report.score
  flushSync(()=>root.querySelector('input[type=checkbox]').click())
  assert.ok(root.textContent.includes('Original match '+original+'%'))
  click('Reset skill review')
  click('Open in Match Studio')
  assert.equal(opened.length,0)
  click('Replace and open')
  assert.equal(opened.length,1)
  assert.equal(opened[0][2],true)
  click('Edit comparison')
  click('Compare resumes')
  click('Rank resumes')
  assert.equal(cache.inputs.mode,'resumes')
  click('Edit comparison')
  click('Compare jobs')
  let resolve
  props.compare=(r,j,done)=>{resolve=()=>done(scan(r,j))}
  render()
  click('Rank jobs')
  click('Stop comparison')
  resolve()
  assert.equal(stopped,1)
  assert.equal(cache.results,undefined)
  click('Rank jobs')
  flushSync(()=>ui.render(null))
  assert.equal(stopped,2)
  resolve()
  assert.equal(cache.results,undefined)
})

test('web tools request only the pinned file and retry a failed download',async()=>{
  const {publicModule}=await import('./src/public-module.mts')
  const {createHash}=await import('node:crypto')
  const tools=readFileSync('career-tools.json','utf8')
  const pin='sha256-'+createHash('sha256').update(tools).digest('base64')
  const block=readFileSync('index.html','utf8').match(/id="careerTools">(.+?)<\/script>/)[1]
  assert.deepEqual(JSON.parse(block),{integrity:pin})
  const doc={readyState:'complete',getElementById:id=>id==='careerTools'?{textContent:block}:null}
  let calls=0
  const load=async(path,options)=>{
    assert.equal(path,'./career-tools.json')
    assert.equal(options.integrity,pin)
    assert.equal(options.mode,'same-origin')
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    assert.equal(options.referrerPolicy,'no-referrer')
    if(!calls++)return new Response('',{status:503})
    return new Response(tools)
  }
  await assert.rejects(publicModule(doc,'careerTools',load),/unavailable/)
  assert.equal(await publicModule(doc,'careerTools',load),JSON.parse(tools))
  doc.getElementById=()=>({textContent:'{"integrity":"broken"}'})
  await assert.rejects(publicModule(doc,'careerTools',load),/Invalid/)
  assert.equal(calls,2)
})

test('follow-ups cover every active date, support undo and compose for the selected role',async t=>{
  const code=JSON.parse(readFileSync('career-tools.json','utf8'))
  const {createTools}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
  const Career=createTools(React,claims,schedule)
  const {window}=new JSDOM('<div id="root"></div>',{pretendToBeVisual:true})
  const root=window.document.querySelector('#root')
  const ui=mountFixture(t,root)
  let jobs=Array.from({length:8},(_,i)=>({id:'j'+i,title:'Design '+i,company:'Test '+i,
    stage:i===7?'Closed':i===6?'Interview':'Applied',next:'2027-01-0'+(i+1)}))
  const props={mode:'schedule',jobs,today:()=>'2027-01-02',formatDate:d=>d,
    change:(job,next)=>jobs=jobs.map(j=>j===job?{...j,next}:j)}
  const render=props=>flushSync(()=>ui.render(React.createElement(Career,props)))
  render(props)
  const rows=()=>root.querySelectorAll('details')
  assert.equal(rows().length,7)
  assert.match(root.textContent,/2 due · 5 upcoming/)
  assert.match(rows()[0].textContent,/Overdue/)
  assert.match(rows()[1].textContent,/Today/)
  const selected=rows()[6].querySelector('[data-act=follow]').dataset.value
  assert.equal(selected,'j6')
  const form=rows()[6].querySelector('form')
  form.querySelector('input').value='2026-12-31'
  flushSync(()=>form.requestSubmit())
  assert.match(rows()[0].textContent,/Design 6/)
  flushSync(()=>rows()[0].querySelector('.primary').click())
  assert.equal(rows().length,6)
  assert.equal(jobs[6].next,'')
  flushSync(()=>root.querySelector('.dateUpdate button').click())
  assert.equal(jobs[6].next,'2026-12-31')
  assert.equal(rows().length,7)
  render({mode:'follow',jobs:props.jobs,name:'Jamie',selected})
  assert.equal(root.querySelector('select').value,'j6')
  assert.match(root.querySelector('textarea').value,/Design 6/)
  assert.doesNotMatch(root.querySelector('textarea').value,/Test 0/)
})
