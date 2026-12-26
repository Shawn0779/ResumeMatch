import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {checkPagesDirectory} from './scripts/pages-files.mjs'

test('account preflight accepts only the three public files and rejects symlinks', t => {
  const dir=mkdtempSync(join(tmpdir(),'resumematch-pages-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for (const name of ['index.html','_headers','firebase.web.json']) writeFileSync(join(dir,name),'')
  checkPagesDirectory(dir)
  const leftover=join(dir,'unrelated.json')
  writeFileSync(leftover,'{}')
  assert.throws(()=>checkPagesDirectory(dir),/Unexpected/)
  rmSync(leftover)
  const file=join(dir,'index.html')
  rmSync(file)
  symlinkSync(join(dir,'_headers'),file)
  assert.throws(()=>checkPagesDirectory(dir),/Unexpected/)
})
