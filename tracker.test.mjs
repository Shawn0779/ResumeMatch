import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jobsCsv, matchingJobs, orderedJobs} from './src/tracker.mts'

const base={date:'2026-11-08',title:'Analyst',stage:'Applied',company:''}
const versions=new Map([['v1',{name:'Research résumé',r:'Private resume',drafts:{letter:{text:'Private letter'}}}]])
const jobs=[
  {...base,id:'a',score:0,stage:'Closed',next:'2026-11-09',notes:'Ask about onboarding',ver:'v1'},
  {...base,id:'b',company:'Studio 12',next:'2026-11-14',score:80},
  {...base,id:'c',company:'studio 2',next:'2026-11-12',score:80},
  {...base,id:'d',company:'Apple',next:'2026-11-31',score:null},
  {...base,id:'e',company:'Apple',next:'2026-11-12'}
]

test('job ordering keeps stable ties, treats zero as a score, and puts missing fields last',()=>{
  const before=structuredClone(jobs)
  const ids=order=>orderedJobs(jobs,order).map(j=>j.id).join('')
  assert.equal(ids('Company'),'decba')
  assert.equal(ids('Top score'),'bcade')
  assert.equal(ids('Follow-up'),'cebad')
  assert.equal(ids('Recent'),'abcde')
  assert.deepEqual(jobs,before)
})

test('search checks notes and linked names without indexing private resume or draft content',()=>{
  for(const q of ['research résumé','onboarding']) assert.deepEqual(matchingJobs(jobs,versions,q),[jobs[0]])
  assert.deepEqual(matchingJobs(jobs,versions,'analyst studio'),jobs.slice(1,3))
  assert.deepEqual(matchingJobs(jobs,versions,'private'),[])
})

test('the spreadsheet quotes cells, supports Unicode and limits data to tracker columns',()=>{
  const csv=jobsCsv([{...jobs[0],title:'Design, "Web"',company:'Müller',url:'example.org/123'},jobs[3]],versions)
  const rows=csv.split('\r\n')
  assert.equal(csv.charCodeAt(0),0xfeff)
  assert.equal(rows.length,4)
  assert.equal(rows[1],'"Design, ""Web""","Müller","Closed","2026-11-08","","0","Research résumé","https://example.org/123"')
  assert.equal(rows[2],'"Analyst","Apple","Applied","2026-11-08","","","",""')
  assert.doesNotMatch(csv,/Private|onboarding|2026-11-09|2026-11-31/)
})

test('export treats formula-like values as text and drops unusable links',()=>{
  const names=new Map([['v1',{name:'\u200b@name'}]])
  for(const prefix of ['=','-','+','@','＝','＋','＠','－']){
    const title='\t\u0000 '+prefix+'TEST(1,2)'
    const csv=jobsCsv([{...base,title,company:'one\r\ntwo',ver:'v1',url:'javascript:ignored'}],names)
    assert.ok(csv.includes('"'+"'"+prefix+'TEST(1,2)"'))
    assert.ok(csv.includes('"\'@name",""'))
    assert.equal(csv.split('\r\n').length,3)
    assert.doesNotMatch(csv,/javascript|\u0000|\t/)
  }
})
