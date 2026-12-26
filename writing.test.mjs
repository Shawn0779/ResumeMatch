import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scan,tailored,rewriteLine} from './src/engine.mts'

const job='Product Designer at Riverside\nBuild accessible prototypes in Figma and test the results with customers.'
function draft(resume,detail=''){
 const report=scan(resume,job)
 return tailored(report,resume,job,{...report.metadata,name:'Jordan Lee',detail})
}

test('rewrites preserve qualifications, quantities, team attribution and a subject needed by the sentence',()=>{
 assert.equal(rewriteLine('• I have 5 years of experience with Figma.'),'I have 5 years of experience with Figma.')
 assert.equal(rewriteLine('• I have managed a team of 5 people.'),'Managed a team of 5 people.')
 assert.equal(rewriteLine('• I was responsible for managing a team of 5.'),'Managed a team of 5.')
 assert.equal(rewriteLine('• I was responsible for customer service.'),'I was responsible for customer service.')
 assert.equal(rewriteLine('Responsible for design systems.'),'Responsible for design systems.')
 assert.equal(rewriteLine('• Tasked with building a tool for 50 users.'),'Tasked with building a tool for 50 users.')
 assert.equal(rewriteLine('• Helped to build 12 prototypes.'),'Helped build 12 prototypes.')
 assert.equal(rewriteLine('Built a dashboard and trained 5 people, saving $3,500 each year.'),'Built a dashboard and trained 5 people, saving $3,500 each year.')
})

test('a personal reason replaces generic motivation and repeated experiences appear once in a letter',()=>{
 const {letter}=draft([
  'We developed accessible prototypes for 30 users.',
  'I built test coverage for 12 services.',
  'Built test coverage for 12 services.',
  'Responsible for customer support and product feedback.'
 ].join('\n'),'  Your focus on accessible design matters to me  ')
 assert.equal(letter.match(/Your focus on/g)?.length,1)
 assert.match(letter,/Your focus on accessible design matters to me\./)
 assert.equal(letter.match(/I built test coverage for 12 services\./g)?.length,1)
 assert.match(letter,/We developed accessible prototypes for 30 users\./)
 assert.match(letter,/I was responsible for customer support and product feedback\./)
 assert.doesNotMatch(letter,/\bI (I|we|responsible)\b/i)
})

test('résumé headers, contact information and degrees stay intact and out of letter claims',()=>{
 const lines=[
  'Jordan Lee',
  'jordan@example.org | (213) 555-0101',
  'Lead Product Designer at Riverside',
  'Bachelor of Applied Technology, Awarded in 2023',
  'A highly skilled designer with a background in product development'
 ]
 const resume=lines.join('\r\n')+'\r\n  • Worked with developers to improve load times by 24%.'
 const {rewrite,letter}=draft(resume)
 assert.equal(rewrite,lines.join('\r\n')+'\r\n  • Partnered with developers to improve load times by 24%.')
 assert.doesNotMatch(letter,/example\.org|555-0101|lead product designer|highly skilled|bachelor/i)
 assert.match(letter,/I partnered with developers to improve load times by 24%\./)
 assert.match(letter,/Jordan Lee$/)
})

test('short skills-only resumes lead to a neutral letter without invented achievements',()=>{
 const resume='Skills\nFigma, HTML, SQL, JavaScript, CSS, React, Python and data analysis'
 const {letter,rewrite}=draft(resume)
 assert.equal(rewrite,resume)
 assert.ok(letter.includes('Product Designer position at Riverside'))
 assert.doesNotMatch(letter,/I Figma|I was|I (?:built|designed|managed|tested)/i)
 assert.equal(letter.match(/welcome/gi)?.length,1)
})

test('titles and skill names fit the sentence without doubling the role or lowercasing tool names',()=>{
 const text='Designed accessible interfaces in Figma for 6 teams.'
 const report=scan(text,job)
 report.reqSkills=[{label:'Accessibility',hit:true,topic:true},{label:'Figma',hit:true,topic:false}]
 const {letter,interview}=tailored(report,text,job,{title:'Product Designer role'})
 assert.match(letter,/Your focus on accessibility and Figma/)
 assert.doesNotMatch(letter,/role position/)
 assert.match(interview,/What drew you to the Product Designer role\?/)
})
