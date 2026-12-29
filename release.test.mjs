import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {checkPagesDirectory,publicFiles} from './scripts/pages-files.mjs'

test('account preflight accepts only the approved static and install files and rejects symlinks', t => {
  const dir=mkdtempSync(join(tmpdir(),'resumematch-pages-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for (const name of publicFiles) {
    mkdirSync(dirname(join(dir,name)),{recursive:true})
    writeFileSync(join(dir,name),'')
  }
  checkPagesDirectory(dir)
  const nested=join(dir,'resume-checker','private.json')
  writeFileSync(nested,'{}')
  assert.throws(()=>checkPagesDirectory(dir),/Unexpected/)
  rmSync(nested)
  symlinkSync(join(dir,'_headers'),nested)
  assert.throws(()=>checkPagesDirectory(dir),/Unexpected/)
  rmSync(nested)
  const leftover=join(dir,'unrelated.json')
  writeFileSync(leftover,'{}')
  assert.throws(()=>checkPagesDirectory(dir),/Unexpected/)
  rmSync(leftover)
  const file=join(dir,'index.html')
  rmSync(file)
  symlinkSync(join(dir,'_headers'),file)
  assert.throws(()=>checkPagesDirectory(dir),/Unexpected/)
})

test('the launch page describes a single free app and lists only the public pages', async () => {
  const {readFileSync} = await import('node:fs')
  const {JSDOM} = await import('jsdom')
  const {account,sections} = await import('./scripts/public-site.mjs')
  const read = name => readFileSync(name,'utf8')
  const doc = new JSDOM(read('index.html')).window.document
  assert.equal(account.protocol,'https:')
  assert.equal(account.href,account.origin+'/')
  assert.equal(doc.querySelectorAll('link[rel=canonical]').length,1)
  assert.equal(doc.querySelector('link[rel=canonical]').href,account.href)
  const meta = key => doc.querySelector('meta[property="' + key + '"],meta[name="' + key + '"]').content
  assert.equal(meta('og:url'),account.href)
  const app = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)
  assert.equal(app['@type'],'WebApplication')
  assert.equal(app.url,account.href)
  assert.equal(app.isAccessibleForFree,true)
  assert.equal(app.offers.price,'0')
  assert.ok(doc.querySelector('main h1') && /JavaScript/.test(doc.querySelector('noscript').textContent))
  for (const prefix of ['og:','twitter:']) {
    assert.equal(meta(prefix+'title'),doc.title)
    assert.equal(meta(prefix+'description'),meta('description'))
    assert.equal(meta(prefix+'image'),new URL('match-preview.png',account).href)
  }
  const preview = readFileSync('match-preview.png')
  assert.equal(preview.readUInt32BE(16),Number(meta('og:image:width')))
  assert.equal(preview.readUInt32BE(20),Number(meta('og:image:height')))
  assert.ok(read('robots.txt').includes('Sitemap: '+new URL('sitemap.xml',account)))
  const xml = new JSDOM(read('sitemap.xml'),{contentType:'application/xml'}).window.document
  assert.deepEqual([...xml.querySelectorAll('loc')].map(el=>el.textContent),[account.href,...sections.map(s=>new URL(s,account).href)])
  assert.match(read('404.html'),/name="robots" content="noindex"/)
})

test('Search Console ownership is limited to the production account homepage', async () => {
  const {readFileSync} = await import('node:fs')
  const {JSDOM} = await import('jsdom')
  const {accountPage,productionProject} = await import('./scripts/public-site.mjs')
  const guest = readFileSync('index.html','utf8')
  const production = accountPage(guest,productionProject)
  const doc = new JSDOM(production).window.document
  const selector = 'meta[name="google-site-verification"]'
  assert.equal(doc.querySelectorAll(selector).length,1)
  assert.match(doc.head.querySelector(selector).content,/^[A-Za-z0-9_-]{43}$/)
  assert.ok(production.replace(/<meta name="google-site-verification" [^>]+>\n/,'') === guest)
  assert.ok(accountPage(guest,undefined) === guest)
  assert.ok(accountPage(guest,'demo-example') === guest)
  assert.doesNotMatch(readFileSync('standalone/ResumeMatch.html','utf8'),/google-site-verification/)
  assert.throws(()=>accountPage(production,productionProject),/unverified homepage/)
})
