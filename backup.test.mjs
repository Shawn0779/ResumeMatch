import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readBackup, planRestore, saveGuestRestore, backupLimitMB} from './src/backup.mts'
import {blankWorkspace} from './src/workspace-data.mts'

const version = {id:'v1', name:'Analyst', date:'2026-02-02', r:'Created weekly reports.', j:'Job description',
  details:{company:'Example'}, drafts:{letter:{text:'Cover letter', source:'Created weekly reports.'}}}
const job = {id:'j1', title:'Analyst', company:'Example', stage:'Applied', date:'2026-02-02',
  url:'https://example.org/jobs/1', notes:'Follow up', ver:'v1'}
const file = (versions=[version], jobs=[job]) => new File([JSON.stringify({versions,jobs})], 'backup.json')

test('old backups preserve drafts and job links without importing identity or sign-in preferences', async () => {
  const data = await readBackup(file([{...version, remember:true, email:'private', details:{...version.details,token:'omit'}}],
    [{...job,other:'ignore'}]))
  assert.deepEqual(JSON.parse(JSON.stringify(data)), {ver:[version],jobs:[job]})
  const plan = planRestore(blankWorkspace(),data)
  assert.equal(plan.jobs[0].ver,plan.ver[0].id)
  assert.equal(plan.unlinked,0)
  assert.equal(planRestore(data,data).skipped,2)
})

test('restoring never replaces newer work or duplicates posting links and detaches missing versions', async () => {
  const existing = {ver:[{...version,r:'Newer edits'}],jobs:[job]}
  const backup = await readBackup(file([version],[
    {...job,id:'j2',url:job.url+'?utm_source=copy'},
    {...job,id:'j3',url:'',ver:'missing'}
  ]))
  const plan=planRestore(existing,backup)
  assert.equal(plan.skipped,2)
  assert.equal(plan.unlinked,1)
  assert.equal(plan.jobs[0].ver,'')
  assert.equal(plan.ver.length,0)
  assert.equal(existing.ver[0].r,'Newer edits')
  assert.equal(backup.jobs[1].ver,'missing')
})

test('rejects oversized, incomplete, unsafe or corrupt backups before any writes', async () => {
  await assert.rejects(readBackup({size:backupLimitMB*1024*1024+1,text(){assert.fail()}}),/backup-size/)
  for(const input of [new File(['{bad'],'a.json'),new File(['{}'],'a.json'),file([version,version]),
    file([{...version,date:'invalid'}]),file([{...version, drafts:{rewrite:{text:5}}}]),
    file([], [{...job, url:'javascript:alert(1)'}]), file([], [job,job])]) {
    await assert.rejects(readBackup(input))
  }
})

test('a storage failure rolls back the first guest write and stale tabs cannot overwrite new data', () => {
  const items=new Map()
  const storage={getItem:k=>items.get(k)??null,removeItem:k=>items.delete(k),setItem(k,v){
    if (k.endsWith(':jobs')) throw Error('quota')
    items.set(k,v)
  }}
  const save=()=>saveGuestRestore(storage,'offline',blankWorkspace(),{ver:[version],jobs:[job]})
  assert.throws(save,/storage-write/)
  assert.equal(items.size,0)
  items.set('rm3:offline:jobs',JSON.stringify([job]))
  assert.throws(save,/conflict/)
  assert.equal(items.size,1)
})
