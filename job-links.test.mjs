import test from 'node:test'
import assert from 'node:assert/strict'
import {postingInfo,postingKey,transferLink} from './src/job-links.mts'

test('Workday detail, apply and recruiting mirrors share one employer-scoped job',()=>{
 const detail='https://northstar.wd5.myworkdayjobs.com/en-US/External/job/Chicago/UX-Designer_JR-88877'
 const apply=detail+'/apply?source=LinkedIn'
 const mirror='https://wd5.myworkdaysite.com/recruiting/northstar/External/job/Chicago/UX-Designer_JR-88877?source=Indeed'
 for(const url of [detail,apply,mirror]){
  assert.deepEqual(postingInfo(url),{url,company:'Northstar',title:'UX Designer',source:'Workday',placeholder:false})
  assert.equal(postingKey(url),postingKey(detail))
 }
 assert.notEqual(postingKey(detail),postingKey(detail.replace('northstar','sunrise')))
 assert.notEqual(postingKey(detail),postingKey(detail.replace('88877','88878')))
 assert.notEqual(postingKey(detail),postingKey(detail.replace('88877','88877-1')))
 assert.equal(postingInfo(detail.replace('UX-Designer_JR-88877','Data_Engineer_88877')).title,'Data Engineer')
})

test('Workable short codes stay editable placeholders until a role is supplied',()=>{
 const url='https://apply.workable.com/north-star/j/AF10CX000A/'
 const apply=url+'apply/?utm_medium=social'
 assert.deepEqual(postingInfo(apply),{url:apply,company:'North Star',title:'Job posting · AF10CX000A',source:'Workable',placeholder:true})
 assert.equal(postingKey(url),postingKey(apply))
 assert.notEqual(postingKey(url),postingKey(url.replace('AF10','BC10')))
 assert.notEqual(postingKey(url),postingKey(url.replace('north-star','sunrise')))
 assert.equal(postingInfo(apply,'QA Analyst at North Star').title,'QA Analyst')
})

test('company-first dropped links use the actual role and keep the original posting URL',()=>{
 const url='https://jobs.eu.lever.co/northstar/7382befe-405c-4b8c-8e86-697686aa891b'
 const drag={'text/uri-list':url,'text/html':'<a href="'+url+'"><b>North Star</b> - Senior UX Designer</a>'}
 const parsed=transferLink({getData:k=>drag[k]})
 assert.deepEqual(postingInfo(parsed.url,parsed.label),{url,company:'Northstar',title:'Senior UX Designer',source:'Lever',placeholder:false})
 assert.equal(postingKey(url),postingKey(url+'/apply?source=profile'))
 assert.equal(postingInfo(url,'Engineering Lead - Product').title,'Engineering Lead - Product')
 assert.equal(postingInfo(url,'Engineering Lead | Northstar').title,'Engineering Lead')
})

test('common boards recognize a posting through its application link',()=>{
 for(const [detail,apply,role,company] of [
  ['https://www.amazon.jobs/en/jobs/1234567/software-engineer-ii','https://amazon.jobs/fr/jobs/1234567/software-engineer-ii/apply?source=ref','Software Engineer II','Amazon'],
  ['https://jobs.smartrecruiters.com/Northstar/873657123456-data-scientist','https://jobs.smartrecruiters.com/Northstar/873657123456-data-scientist/apply?trid=1234','Data Scientist','Northstar'],
  ['https://linkedin.com/jobs/view/1234567','https://www.linkedin.com/jobs/view/software-engineer-at-sunrise-1234567/apply?currentJobId=2345678','Software Engineer','Sunrise']
 ]){
  assert.equal(postingKey(detail),postingKey(apply))
  assert.equal(postingInfo(apply).title,role)
  assert.equal(postingInfo(apply).company,company)
 }
 assert.equal(postingKey('https://job-boards.greenhouse.io/acme/jobs/12345/apply'),postingKey('https://boards.greenhouse.io/embed/job_app?for=acme&token=12345'))
 assert.equal(postingInfo('https://careers.acme.com/jobs/senior-qa-engineer/123456/apply').title,'Senior QA Engineer')
})

test('unknown providers keep their functional parameters and distinct links',()=>{
 const url='https://jobs.example.org/jobs/123456/apply?role=1'
 assert.notEqual(postingKey(url),postingKey(url.replace('role=1','role=2')))
 assert.notEqual(postingKey(url),postingKey(url.replace('123456','123457')))
 assert.equal(postingInfo('https://apply.workable.com.example.org/example/j/23456').source,'apply.workable.com.example.org')
})

test('job label suggestions do not display unrelated URL tokens',()=>{
 assert.equal(postingInfo('https://careers.example.org/jobs/67890?token=private-link').title,'Job posting · 67890')
 assert.equal(postingInfo('https://boards.greenhouse.io/embed/job_app?for=acme&token=77777').title,'Job posting · 77777')
})
