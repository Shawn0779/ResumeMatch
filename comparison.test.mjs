import assert from 'node:assert/strict'
import {test} from 'node:test'
import {claimHints, compareLines, compareSkills} from './src/comparison.mts'

test('line comparison ignores moved lines, surrounding whitespace and different line endings',()=>{
 const diff=compareLines('  Experience   \r\n\r\n• Managed a team.\r\nProjects','Projects\nExperience\n• Managed a team.\n')
 assert.equal(diff.before.count,0)
 assert.equal(diff.after.count,0)
 assert.equal(diff.before.rows[0].text,'  Experience   ')
})

test('each duplicate consumes a single matching line on the other side',()=>{
 const diff=compareLines('A\nA\nB\nC\nD','A\nB\nB\nC\nE')
 const changes=side=>side.rows.filter(row=>row.changed).map(row=>row.text)
 assert.deepEqual(changes(diff.before),['A','D'])
 assert.deepEqual(changes(diff.after),['B','E'])
 assert.equal(diff.after.rows[1].changed,false)
 assert.equal(diff.after.rows[2].changed,true)
})

test('only gains and losses for the same requirements count',()=>{
 const before=[{label:'SQL',hit:false},{label:'Python',hit:true},{label:'CSS',hit:true},{label:'HTML',hit:false}]
 const after=[{label:'Python',hit:false},{label:'Go',hit:true},{label:'HTML',hit:false},{label:'SQL',hit:true}]
 assert.deepEqual(compareSkills(before,after),{gained:['SQL'],lost:['Python']})
})

test('claim reminders flag added metrics, contact placeholders and major omissions',()=>{
 assert.equal(claimHints('Built 10 services','Maintained 10 services'),'')
 const warning=claimHints('Original document with 12 projects, work history and other useful details.','[phone] 12, 34%, 34%')
 assert.match(warning,/\(34%\)/)
 assert.match(warning,/contact placeholders/)
 assert.match(warning,/shorter/)
})
