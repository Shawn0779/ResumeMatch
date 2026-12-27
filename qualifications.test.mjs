import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scan, recommendations, tailored} from './src/engine.mts'
import {duration} from './src/experience.mts'
import {scoreMatch} from './src/scoring.mts'

const today = new Date('2026-06-01T12:00:00Z')
const check = (resume, job) => scan(resume,job,today)
const skill = (result, label) => result.reqSkills.find(x=>x.label===label)
const years = (resume, job) => check(resume,job).evidence.find(item=>item.duration)?.duration
const priority = report => Object.fromEntries(report.reqSkills.map(s=>[s.label,s.priority]))

test('skills and experience normalize the 3, 2 and 1 priority weights independently',()=>{
  const items=['Required','General','Preferred'].map((priority,i)=>({priority,hit:i===0,score:i===2?100:0}))
  const result=scoreMatch({reqSkills:items,evidence:items,keywords:[],checks:[{pass:true}]})
  assert.deepEqual(result.metrics,[['Skills',50,45],['Relevant experience',17,30],['Formatting',100,10]])
  assert.equal(result.score,44)
  const cv='Built SQL reports for 12 stores.'
  const a=check(cv,'Required qualifications\nSQL\nNice-to-have\nPython')
  const b=check(cv,'Nice to have\nSQL\nMinimum requirements\nPython')
  assert.equal(a.metrics[0][1],75)
  assert.equal(b.metrics[0][1],25)
  assert.ok(a.score>b.score)
  assert.ok(a.ats.score>b.ats.score)
})

test('bullets inherit headings, inline qualifiers override them, responsibilities reset them',()=>{
  const result=check('Excel','Data Analyst\nMinimum qualifications:\n• SQL\n• Python preferred.\n• Excel\nBonus:\n• Tableau\nResponsibilities\n• Build dashboards in Power BI.')
  assert.deepEqual(priority(result),{SQL:'Required',Python:'Preferred',Excel:'Required',Tableau:'Preferred','Data visualization':'General','Power BI':'General'})
  assert.equal(result.evidence.length,5)
  assert.deepEqual(priority(check('','SQL (required), Python (preferred). Excel is a plus.')),{SQL:'Required',Python:'Preferred',Excel:'Preferred'})
  assert.deepEqual(priority(check('','Must have: Python; SQL preferred. AWS is not required.')),{Python:'Required',SQL:'Preferred'})
  assert.deepEqual(priority(check('','Required skills: Python, SQL\nPreferred skills: Docker, AWS')),{Python:'Required',SQL:'Required',Docker:'Preferred',AWS:'Preferred'})
})

test('duplicate requirements keep the stronger explicit priority, without counting twice',()=>{
  const once=check('Used SQL to reconcile orders.','Requirements\nSQL\nPreferred\nPython')
  const duplicate=check('Used SQL to reconcile orders.','Preferred\nSQL\nRequirements\nSQL\nPreferred\nPython')
  assert.equal(duplicate.evidence.length,2)
  assert.equal(duplicate.reqSkills.length,2)
  assert.equal(duplicate.score,once.score)
  assert.equal(skill(duplicate,'SQL').priority,'Required')
  assert.deepEqual(check('','Requirements\nNo SQL experience required.\nPython not required.').evidence,[])
})

test('late mandatory qualifications survive the bounded evidence comparison',()=>{
  const report=check('SQL','Responsibilities\n'+Array.from({length:40},(_,i)=>'Organize documentation for area '+i+'.').join('\n')+'\nRequired skills\nSQL')
  assert.equal(report.evidence.length,32)
  assert.equal(report.evidence.at(-1).need,'SQL')
  assert.equal(skill(report,'SQL').priority,'Required')
})

test('a tool list counts toward coverage, not a strong work example',()=>{
  const job='Required skills\nExcel'
  const listed=check('Skills: Excel',job)
  const used=check('Skills: Excel\nUsed Excel to reconcile 20 weekly invoices.',job)
  assert.equal(listed.metrics[0][1],100)
  assert.equal(skill(listed,'Excel').support,'Listed')
  assert.equal(listed.evidence[0].status,'Partial')
  assert.deepEqual(listed.evidence[0].listed,['Excel'])
  assert.equal(skill(used,'Excel').support,'Demonstrated')
  assert.equal(used.evidence[0].example,'Used Excel to reconcile 20 weekly invoices.')
  assert.equal(used.evidence[0].status,'Strong')
  assert.ok(used.metrics[1][1]>listed.metrics[1][1])
  assert.ok(listed.ats.items.some(i=>i.title.includes('how you used Excel') && !i.replacement))
  assert.equal(skill(check('I have not used Excel.',job),'Excel').support,'Missing')
  assert.equal(skill(check('Education\nBachelor of Science','A bachelor’s degree is required.'),'Bachelor’s degree').support,'Stated')
})

test('actions win over keyword stuffing, and mixed lists explain the remaining gap',()=>{
  const cv='Skills: Python, SQL, AWS\nBuilt SQL pipelines for reporting.\nUsed Python to validate the output.'
  const a=check(cv,'Python, SQL and AWS required.')
  assert.deepEqual(a.evidence[0].listed,['AWS'])
  assert.equal(a.evidence[0].status,'Partial')
  assert.doesNotMatch(a.evidence[0].example,/^Skills:/)
  assert.equal(a.score,check(cv+'\nSkills: AWS, AWS, SQL, Python','Python, SQL and AWS required.').score)
})

test('experience thresholds support ranges, spelled-out numbers, decimals and months',()=>{
  for(const [text,expected] of [['3–5 years of SQL',36],['two to four years of experience',24],['3+ yrs with Excel',36],
    ['At least 18 months of patient care',18],['1.5 years of retail experience',18],['Five years in sales',60]]) {
    assert.equal(duration(text),expected,text)
  }
  for(const excluded of ['18 years of age','three years ago','4 year degree','12 month contract','last two years','0 years required','no prior experience required','five years of college']) assert.equal(duration(excluded),null,excluded)
})

test('a duration is specific to the skill, never borrowed from another position',()=>{
  const job='Required\n3+ years of Python experience.'
  const cv='Five years working in retail and one year using Python.'
  const short=check(cv,job).evidence[0]
  assert.equal(short.duration.months,12)
  assert.equal(short.duration.minimum,36)
  assert.equal(short.status,'Partial')
  const qualified=check('Four years of Python experience.',job).evidence[0]
  assert.equal(qualified.duration.months,48)
  assert.equal(qualified.duration.source,'Stated')
  assert.equal(qualified.status,'Strong')
  assert.ok(qualified.score>short.score)
  const unclear=check('Five years in retail.\nBuilt Python tools to process orders.',job).evidence[0]
  assert.equal(unclear.duration.months,null)
  assert.equal(unclear.status,'Partial')
  assert.ok(short.score >= unclear.score)
  assert.equal(years('No previous experience with Python.\nThree years working with Java.',job).source,'Unknown')
})

test('overlapping jobs count once, unrelated roles, gaps and education do not count',()=>{
  const cv=['Work experience','Analyst | Jan 2020 – Jan 2022','Built SQL reports.',
    'Analyst | 01/2021 - 01/2023','Wrote SQL queries.','Designer | January 2023 - January 2024',
    'Prototyped layouts in Figma.','Data Analyst | Jun 2025 – Present','Used SQL to validate entries.',
    'Education','College | 2011 - 2019','SQL coursework.'].join('\n')
  const result=years(cv,'5+ years of SQL')
  assert.equal(result.source,'Dated roles')
  assert.equal(result.months,48)
  assert.deepEqual(result.dates,['Analyst | Jan 2020 – Jan 2022','Analyst | 01/2021 - 01/2023','Data Analyst | Jun 2025 – Present'])
  assert.match(result.summary,/4 years/)
  assert.equal(years(cv,'Minimum 2 years of work experience').months,60)
  assert.equal(years(cv,'At least 2 years with Figma').months,12)
  assert.equal(years(cv,'Minimum 3 years using Java').months,null)
  assert.equal(years('Employment\nAnalyst | 2020 - 2022\nUsed SQL.', '2 years of SQL').months,24)
  assert.equal(years('Experience\nAnalyst | 2024 – 2022\nSQL\nAnalyst | 2027 – 2030\nSQL','2 years of SQL').months,null)
})

test('explicit experience overrides estimated dates without stacking the two',()=>{
  const cv='Two years of Python experience.\nWork history\nDeveloper | 2016 - 2024\nCreated Python packages.'
  const result=years(cv,'Five years of Python required.')
  assert.equal(result.source,'Stated')
  assert.equal(result.months,24)
  assert.equal(result.example,'Two years of Python experience.')
})

test('titles convey role level without granting years or disqualifying someone',()=>{
  const junior='Junior Data Analyst | Jan 2020 – Mar 2021\nUsed Excel for analysis.'
  const report=check(junior,'Senior Data Analyst\nRequired: Excel')
  assert.equal(report.seniority.target,'Senior')
  assert.equal(report.seniority.resume.level,'Junior')
  assert.equal(report.score,check(junior,'Data Analyst\nRequired: Excel').score)
  assert.equal(check('Led a team of 5 analysts.','Lead Software Engineer').seniority.resume,null)
  assert.equal(check('Trained new hires.','Lead a team of associates').seniority,null)
  assert.equal(check('Supported senior customers.','Entry-level Support Specialist').seniority.resume,null)
  assert.equal(check('Sr. Nurse | 2021 - 2023','Senior Nurse').seniority.resume.level,'Senior')
})

test('priorities reach editing advice without adding missing requirements to the draft',()=>{
  const cv='Built a tool to parse large text files for our finance team.'
  const job='Optional\nPython\nRequired\nSQL'
  const report=check(cv,job)
  assert.equal(recommendations(report)[0][0],'Show evidence for SQL')
  assert.match(recommendations(report).find(([title])=>title==='Optional skills')[1],/Python/)
  const tip=report.ats.items.find(i=>i.title==='Show relevant skills').tip
  assert.match(tip,/SQL/)
  assert.doesNotMatch(tip,/Python/)
  const drafts=tailored(report,cv,job,{})
  assert.doesNotMatch(drafts.rewrite+drafts.letter,/SQL|Python/)
})

test('overlap resolution keeps independent mentions without granting nested skills',()=>{
 const job='Required: React Native\nPreferred: React'
 const before=check('Built React Native applications.',job)
 const after=check('Built React Native applications. Developed a React app.',job)
 assert.deepEqual(priority(before),{'React Native':'Required',React:'Preferred'})
 assert.equal(skill(before,'React').hit,false)
 assert.equal(skill(after,'React').support,'Demonstrated')
 assert.equal(skill(check('Designed email marketing campaigns.','Email marketing and marketing required.'),'Marketing').hit,true)
 assert.equal(skill(check('Used email marketing.','Marketing required.'),'Marketing').hit,false)
})

test('a qualifier at the end of the second clause does not demote the first',()=>{
 for(const job of ['Required: SQL, Python preferred.', 'We require SQL, but Python is preferred.','Required: SQL and optional Python']) {
   assert.deepEqual(priority(check('',job)),{SQL:'Required',Python:'Preferred'},job)
 }
 assert.equal(check('','Preferred qualifications:\nAt least two years of SQL').evidence[0].priority,'Preferred')
})

test('tool-first duration claims stay separate and date ranges in a title survive contact filtering',()=>{
 const result=check('SQL 5 years, Python 1 year','3 years of SQL and 3 years of Python')
 assert.deepEqual(result.evidence.map(e=>e.duration.months),[60,12])
 assert.equal(years('Senior Software Engineer | 2019 - 2024','3 years of software engineering').months,60)
 const report=check('Registered Nurse | 2018 - 2024\nProvided patient care.', 'RN required. 3 years of patient care experience.')
 assert.equal(skill(report,'RN').support,'Stated')
 assert.equal(report.evidence[1].duration.months,72)
 assert.equal(check('Nurse | 213-555-0110 | BLS','BLS required').reqSkills[0].hit,false)
})
