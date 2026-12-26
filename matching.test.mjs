import {test} from 'node:test'
import assert from 'node:assert/strict'
import {found,scan} from './src/engine.mts'

const labels=text=>found(text).map(skill=>skill.label)

test('skills in short PDF rows count, with the original line as evidence',()=>{
 const tools=['C++','SQL','AWS','Git','C#','R']
 const rows=tools.join('\n')
 const report=scan('Skills\n'+rows,'Required tools\n'+rows)
 assert.deepEqual(report.reqSkills.map(k=>k.label),tools)
 assert.deepEqual(report.reqSkills.map(k=>k.evidence),tools)
 assert.deepEqual(report.evidence.map(row=>row.need),tools)
 assert.equal(report.metrics.find(([name])=>name==='Skills')[1],100)
})

test('compact lists recognize technical punctuation and aliases without matching substrings',()=>{
 assert.deepEqual(labels('Golang|JavaScript·PostgreSQL•C++|C#|.NET'),['Go','JavaScript','PostgreSQL','C++','C#','.NET'])
 assert.deepEqual(labels('Ready to go to work on NoSQL services.'),['NoSQL'])
})

test('negative statements do not earn overlap credit for the explicitly denied tools',()=>{
 const job='Developer\nProficiency in Python, MongoDB or Linux.'
 const negative=scan('No previous knowledge of Python, MongoDB or Linux.',job)
 const positive=scan('Built an inventory service in Python with MongoDB on Linux.',job)
 assert.equal(negative.reqSkills.length,3)
 assert.ok(negative.reqSkills.every(k=>!k.hit&&!k.evidence))
 assert.equal(negative.evidence[0].status,'Gap')
 assert.equal(negative.evidence[0].example,'')
 assert.ok(positive.reqSkills.every(k=>k.hit))
 assert.ok(positive.score>negative.score)
})

test('a denial stops at the next claim and leaves subsequent positive evidence intact',()=>{
 assert.deepEqual(labels('No prior experience with Java or C++. Built Java services after training.'),['Java','Training'])
 assert.deepEqual(labels('Without prior experience with AWS, I used Docker and PostgreSQL.'),['Docker','PostgreSQL'])
 assert.deepEqual(labels('Not only React but also TypeScript.'),['React','TypeScript'])
 const result=scan('No prior experience with SQL.\nBuilt dashboards using SQL.','SQL experience is required.')
 assert.equal(result.reqSkills[0].evidence,'Built dashboards using SQL.')
})

test('tools explicitly waived by the posting are absent from the list of requested skills',()=>{
 const job='Engineer\nPython and Java are not required.\nNo prior SQL experience required.\nExperience with Go is essential.'
 const resume='Developed Go services for customer billing.'
 const report=scan(resume,job)
 assert.deepEqual(report.reqSkills.map(k=>k.label),['Go'])
 assert.deepEqual(report.evidence.map(e=>e.need),['Experience with Go is essential.'])
 assert.equal(report.score,scan(resume,'Engineer\nExperience with Go is essential.').score)
 const waived=scan(resume,'No prior SQL experience required.')
 assert.deepEqual(waived.evidence,[])
 assert.ok(Number.isFinite(waived.score))
})

test('Scrum Master and master data are not graduate degrees',()=>{
 const job='A master’s degree in computer science is required.'
 const result=scan('Certified Scrum Master in charge of master data quality.',job)
 assert.equal(result.reqSkills.find(s=>s.label==='Master’s degree').hit,false)
 assert.deepEqual(labels('Master of Science, 2025'),['Master’s degree'])
 assert.deepEqual(labels('Scrum Master with a Master’s degree'),['Scrum','Master’s degree'])
})

test('resume-only ATS checks have a transparent sum and no invented job requirements',()=>{
 const cv='Rae Carter\nExperience\n• Responsible for creating reports in order to brief teams.\nReferences available upon request.'
 const a=scan(cv,'   ')
 assert.equal(a.ats.hasJob,false)
 assert.equal(a.ats.score,a.ats.metrics.reduce((sum,[,n])=>sum+n,0))
 assert.equal(a.ats.metrics.reduce((sum,[,,max])=>sum+max,0),100)
 assert.equal(a.score,a.ats.score)
 assert.deepEqual(a.evidence,[])
 assert.deepEqual(new Set(a.ats.items.map(x=>x.kind)),new Set(['Add','Remove','Improve']))
 const b=scan('Rae Carter\nrae@example.org | 818 555 0103\nExperience\n• Created 40 reports to brief teams.\n• Trained 12 analysts to review monthly revenue.\nSkills\nSQL','')
 assert.ok(b.ats.score>a.ats.score&&b.ats.score<=100)
 assert.ok(!b.ats.items.some(x=>x.title==='Complete your contact details'))
})
test('duplicate lines do not add experience points and fix offsets include leading empty lines',()=>{
 const line='• Built 18 accessible test cases for the QA team.'
 const cv='\n\nName Here\nEXPERIENCE\n'+line
 const a=scan(cv,''),b=scan(cv+'\n'+line,'')
 assert.equal(a.ats.metrics[1][1],b.ats.metrics[1][1])
 assert.equal(b.ats.items.find(x=>x.title==='Repeated line').index,5)
 assert.ok(b.ats.score<a.ats.score)
})
test('job-specific ATS scores combine the match and readiness metrics without writing missing skills into a resume',()=>{
 const cv='Alex Lee\nExperience\n• Worked with a team to create interactive dashboards in Python.'
 const a=scan(cv,'Required skills include Python and SQL. Java is not required.')
 assert.equal(a.ats.score,Math.round(.7*a.score+.3*a.ats.readiness))
 const gap=a.ats.items.find(x=>x.title==='Show relevant skills')
 assert.match(gap.tip,/SQL/)
 assert.equal(gap.replacement,null)
 assert.ok(!a.ats.items.some(x=>x.replacement?.includes('SQL')))
})

test('denying tools cannot earn a skill hit, wording credit or a strong example',()=>{
 const job='Data Analyst at Nova\nRequired skills\nPython and SQL experience required.'
 const start='Taylor Sample\nEXPERIENCE\nBuilt reports in Excel for 20 colleagues.\n'
 const control=scan(start, job)
 for(const claim of ["I haven't used Python or SQL.",'I haven’t used Python or SQL.',
  'I have not used Python or SQL.','I did not use Python or SQL.',
  'I’ve never used Python or SQL.',"I don't know Python or SQL.",
  'I have no prior experience with Python or SQL.']){
  const result=scan(start+claim,job)
  assert.ok(result.reqSkills.every(skill=>!skill.hit&&!skill.evidence),claim)
  assert.deepEqual(result.evidence,control.evidence,claim)
  assert.deepEqual(result.keywords,control.keywords,claim)
  assert.equal(result.score,control.score,claim)
 }
 assert.ok(scan(start+'I used Python and SQL.',job).score>control.score)
})

test('lists, contrasts, punctuation, and waived qualifications keep their own scope',()=>{
 for(const text of [
  'No experience in customer service, technical support, or training.',
  'I have not worked with phone systems, customer service, or technical support.',
  'Python and SQL were not required.', "Python and SQL aren't necessary.",
  'I haven’t used Node.js, .NET, Python, or C++.'
 ])assert.deepEqual(labels(text),[],text)
 assert.deepEqual(labels('I built a dashboard with Python, but never used SQL.').filter(x=>['SQL','Python'].includes(x)),['Python'])
 assert.deepEqual(labels('I did not use SQL, I built APIs in Python.').filter(x=>['SQL','Python'].includes(x)),['Python'])
 assert.deepEqual(labels('Python is required, SQL is not required.'),['Python'])
 assert.deepEqual(labels('Without prior experience in Java, developed APIs in .NET.').filter(x=>['Java','.NET'].includes(x)),['.NET'])
 assert.deepEqual(labels('Not only React but also TypeScript. NoSQL.'),['React','TypeScript','NoSQL'])
})

test('skill evidence prefers a measured action and preserves the source line',()=>{
 const list='Skills: SQL, Python'
 const action='Built SQL reports for customer support.'
 const result='Automated SQL reports for 15 regional teams.'
 const denied='I have not built Python tools for 100 clients.'
 const job='Analyst\nSQL and Python required.'
 const report=scan([list,action,result,denied].join('\n'),job)
 assert.equal(report.reqSkills.find(k=>k.label==='SQL').evidence,result)
 assert.equal(report.reqSkills.find(k=>k.label==='Python').evidence,list)
 assert.equal(report.score,scan([result,action,list,denied].join('\n'),job).score)
 assert.equal(scan([list,action].join('\n'),job).reqSkills[0].evidence,action)
 assert.deepEqual(labels('SQL is not necessary, Python required.'),['Python'])
})
