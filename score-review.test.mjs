import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {JSDOM} from 'jsdom'
import * as React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import axe from 'axe-core'
import {scan,claims} from './src/engine.mts'
import {combinedScore} from './src/scoring.mts'
import {reviewScore} from './src/score-review.mts'
import * as bullets from './src/bullet-review.mts'
import {rank,sharedGaps} from './src/career.mts'

const reviewBullets=text=>bullets.reviewBullets(text,claims)
const transferPairs=(resume,job)=>bullets.transferPairs(resume,job,claims)
const first='• Worked on quarterly sales reports for regional managers.'
const cv=['','Alex Rivera','Experience',first,'• Trained 12 associates in handling customer requests.',first,
  '• Helped with stock checks and ordering.','Skills','Excel, SQL'].join('\n')
const posting='Reporting analyst at Studio\nRequired qualifications\nExcel, SQL and Python required.\nTrain new staff on reporting.'
const total = rows=>rows.reduce((sum,m)=>sum+m.lost,0)

test('the point gaps reconcile for resume only, job match, combined score and omitted categories',()=>{
  for (const job of ['',posting,'Write and revise the introduction.','Figma and SQL']) {
    const report=scan(cv,job)
    for (const kind of job ? ['resume','match'] : ['resume']) {
      const {score,original,metrics}=reviewScore(report,kind,[])
      assert.equal(score,original)
      assert.equal(score,kind==='resume' ? report.ats.score : report.score)
      assert.equal(total(metrics),100-score)
      assert.equal(metrics.length,(kind==='resume'?3:0)+(job?report.metrics.length:0))
      for(const [index,m] of metrics.entries()) {
        assert.ok(Number.isInteger(m.lost) && m.lost>=0)
        if (m.lost) assert.ok(m.tip)
        if (index) assert.ok(m.lost<=metrics[index-1].lost)
      }
    }
  }
})

test('reviewing a skill changes only the local estimate, including the 70/30 weight',()=>{
  const report=scan(cv,posting)
  const snapshot=structuredClone(report)
  const index=report.reqSkills.findIndex(item=>item.label==='Python' && !item.hit)
  assert.ok(index>=0)
  const match=reviewScore(report,'match',[index])
  const resume=reviewScore(report,'resume',[index])
  assert.equal(match.score,rank([{report,corrections:[index]}])[0].score)
  assert.ok(match.score>report.score)
  assert.equal(resume.score,combinedScore(report.ats.readiness,match.score))
  assert.equal(total(resume.metrics),100-resume.score)
  assert.deepEqual(report,snapshot)
})

test('work examples locate every weak opening and the correct duplicate after blank lines',()=>{
  const {findings,count}=reviewBullets(cv.replaceAll('\n','\r\n'))
  assert.equal(count,4)
  assert.deepEqual(findings.map(f=>[f.index,f.title]),[[3,'Vague opening'],[5,'Repeated bullet'],[6,'Vague opening']])
  assert.equal(findings[1].related.index,3)
  assert.equal(findings[1].line,first)
})

test('near repeats and repeated verbs are hints, while unrelated examples and skill lists are ignored',()=>{
  const near=reviewBullets('Projects\n• Created monthly inventory reports for the retail operations team.\n• Created weekly inventory reports for the retail operations team.')
  assert.equal(near.findings[0].title,'Similar wording')
  const verbs=reviewBullets('• Led a technical team of eight.\n• Led morning check-ins with volunteers.\n• Led workshops on spreadsheet fundamentals.')
  assert.deepEqual(verbs.findings.map(f=>f.title),['Repeated opening'])
  assert.equal(verbs.findings[0].index,2)
  assert.equal(reviewBullets('Skills\n• Worked on Excel, Word, Python\n• Worked on Excel, Word, Python').count,0)
  assert.equal(reviewBullets('• Built a new team training plan.\n• Built dashboards to monitor sales metrics.').findings.length,0)
  for (const title of ['Selected Projects','Project Experience','Internships','Work Experience']) {
    assert.equal(reviewBullets('Education\n• Completed a degree program.\n'+title+'\n'+first).findings[0].index,3)
  }
  const limit=reviewBullets(Array.from({length:175},(_,i)=>'• Reviewed case '+i+' with a client.').join('\n'))
  assert.equal(limit.count,160)
  assert.ok(limit.limited)
})

test('transferable examples require positive evidence in both documents and preserve the source wording',()=>{
  const pairs=transferPairs(cv,posting)
  const coach=pairs.find(p=>p.label==='Coaching')
  assert.equal(coach.line,cv.split('\n')[coach.index])
  assert.equal(coach.need,'Train new staff on reporting.')
  assert.deepEqual(transferPairs('• Never trained the support team.',posting),[])
  assert.deepEqual(transferPairs(cv,'Training is not required.'),[])
  assert.deepEqual(transferPairs(cv,'Training\nLunch is provided.'),[])
  assert.deepEqual(transferPairs('• Verified daily cash deposits at close.','Check accuracy before submitting invoices.').map(x=>x.label),['Accuracy'])
})

test('cross-comparison highlights are based on reviewed hits and refer to original inputs',()=>{
  const item=(report,corrections=[])=>({report,corrections})
  const a=scan(cv,posting),b=scan(cv,'Data analyst\nPython and SQL required for analysis.')
  const idx=a.reqSkills.findIndex(s=>s.label==='Python')
  const common=sharedGaps('jobs',rank([item(a),item(b)]))
  assert.deepEqual(common.find(s=>s.label==='Python').entries,[1,2])
  assert.ok(!sharedGaps('jobs',rank([item(a,[idx]),item(b)])).some(g=>g.label==='Python'))
  const versions=rank([item(scan('• Wrote complex SQL queries for a client.',posting)),
    item(scan('• Trained new staff on reporting and trained 12 analysts.\nSkills\nPython and Excel',posting))])
  assert.equal(versions[0].index,1)
  assert.deepEqual(sharedGaps('resumes',versions).find(g=>g.label==='SQL').entries,[1])
})

test('the packaged score sheet supports keyboard-accessible controls, exact-line jumps and isolated corrections',async t=>{
  const html=readFileSync('index.html','utf8')
  const source=JSON.parse(html.match(/id="careerTools">(.+?)<\/script>/)[1])
  const {createTools}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
  const Career=createTools(React,claims)
  const {window}=new JSDOM('<html lang="en"><head><title>ResumeMatch</title></head><body><main><h1>Match Studio</h1><dialog open aria-labelledby="title"><h2 id="title">Score review</h2><div id="root"></div></dialog></main></body></html>',{runScripts:'outside-only',pretendToBeVisual:true})
  globalThis.window=window
  const root=window.document.getElementById('root')
  const ui=createRoot(root)
  t.after(async()=>{
    ui.unmount()
    await new Promise(setImmediate)
    window.close()
    delete globalThis.window
  })
  const jumps=[]
  const report=scan(cv,posting)
  const props={mode:'score',kind:'match',resume:cv,job:posting,report,locate:i=>jumps.push(i),slider:()=>({sync(){},dispose(){}})}
  const render=()=>flushSync(()=>ui.render(React.createElement(Career,props)))
  const click=title=>flushSync(()=>{
    const control=[...root.querySelectorAll('button')].find(node=>node.textContent===title)
    assert.ok(control,title)
    control.click()
  })
  window.eval(axe.source)
  async function check() {
    const {violations}=await window.axe.run(window.document,{
      runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
      rules:{'color-contrast':{enabled:false}}
    })
    assert.deepEqual(Array.from(violations,v=>v.id),[])
  }
  render()
  assert.match(root.textContent,/Where you lost/)
  await check()
  click('Bullets')
  click('Show line 6 in draft')
  assert.deepEqual(jumps,[5])
  await check()
  click('Skills')
  const toggle=[...root.querySelectorAll('.labSkill')].find(node=>node.textContent.startsWith('Python')).querySelector('input')
  flushSync(()=>toggle.click())
  assert.match(root.textContent,/Reviewed estimate/)
  await check()
  flushSync(()=>ui.render(null))
  props.kind='resume'
  render()
  assert.match(root.textContent,/Reviewed estimate/)
  click('Skills')
  click('Reset skill review')
  assert.doesNotMatch(root.textContent,/Reviewed estimate/)
  flushSync(()=>root.querySelector('.labSkill input').click())
  assert.match(root.textContent,/Reviewed estimate/)
  flushSync(()=>ui.render(null))
  props.job=''
  props.report=scan(cv,'')
  render()
  assert.doesNotMatch(root.textContent,/Reviewed estimate/)
  assert.equal(root.querySelectorAll('.labModes button').length,2)
})
