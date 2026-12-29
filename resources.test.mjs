import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {JSDOM} from 'jsdom'
import axe from 'axe-core'
import {calendar} from './src/calendar.mts'
import {profileDraft,mount} from './src/guides/profile.mts'
import {resources,guides} from './src/guides/content.mjs'
import {account,github} from './scripts/public-site.mjs'
import {appFiles} from './scripts/pages-files.mjs'

const read = path=>readFileSync(path,'utf8')
test('the six guides and two resources have accessible, independent public pages and working relative links',async()=>{
  const urls=new Set([account.href,...resources.map(page=>new URL(page.slug+'/',account).href)])
  assert.equal(guides.length,6)
  assert.match(read('guides.css'),/Lucide Icons and Contributors/)
  assert.equal(urls.size,9)
  for(const page of resources) {
    const path=page.slug+'/index.html'
    assert.ok(appFiles.includes(path))
    const canonical=new URL(page.slug+'/',account).href
    const html=read(path)
    const dom=new JSDOM(html,{url:canonical,runScripts:'outside-only',pretendToBeVisual:true})
    try {
      const doc=dom.window.document
      assert.equal(doc.querySelector('link[rel=canonical]').href,canonical)
      assert.equal(doc.querySelector('meta[property="og:url"]').content,canonical)
      assert.equal(doc.querySelector('meta[name="description"]').content,page.intro)
      assert.equal(JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent).url,canonical)
      assert.equal(doc.querySelectorAll('h1').length,1)
      assert.equal(doc.querySelector('h1').textContent,page.name)
      assert.doesNotMatch(html,/google-site-verification|firebase\.web\.json|<svg[^>]*>undefined/)
      if(page.action) {
        assert.equal(doc.querySelector('.primary').hash,'#'+page.action)
        assert.equal(doc.querySelectorAll('ol li').length,3)
        assert.ok(doc.querySelector('.improved+p').textContent)
      }
      for(const a of doc.links) {
        if(a.hostname==='github.com')continue
        const url=new URL(a.href)
        url.hash=''
        assert.ok(urls.has(url.href),url.href)
        const guest=new URL(a.getAttribute('href'),new URL(page.slug+'/',github))
        assert.ok(guest.href.startsWith(github.href))
      }
      dom.window.eval(axe.source)
      const audit=await dom.window.axe.run(doc,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']},rules:{'color-contrast':{enabled:false}}})
      assert.equal(audit.violations.length,0,path+' '+audit.violations.map(row=>row.id+' '+row.nodes.map(n=>n.target)))
    } finally { dom.window.close() }
  }
})

test('only supported guide entries launch tools, with sample content and no saved records',async()=>{
  const html=read('index.html')
  for(const [hash,expected] of Object.entries({build:'dialog[open] .builder',sample:'#matchReport',letter:'#draft',interview:'[data-act="practice"]',rewrite:'#draft',scan:'#job',wipe:'#job'})){
    const dom=new JSDOM(html,{url:github.href+'#'+hash,runScripts:'outside-only',pretendToBeVisual:true})
    const w=dom.window, doc=w.document
    try {
      Object.assign(w,{structuredClone,TextEncoder,TextDecoder,Response,AbortSignal,scrollTo(){},
        matchMedia:q=>({matches:q.includes('reduced-motion'),addEventListener(){}}),fetch:async()=>Response.json({})})
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
      w.HTMLDialogElement.prototype.close=function(){this.open=false}
      for(const script of doc.querySelectorAll('script:not([type])'))w.eval(script.textContent)
      await new Promise(setImmediate)
      assert.ok(doc.querySelector(expected),hash)
      if(['letter','interview','rewrite'].includes(hash)) assert.ok(doc.querySelector('[data-act="tool"][data-value="'+hash+'"][aria-pressed=true]'))
      assert.equal(w.location.hash,hash==='wipe'?'#wipe':'')
      assert.deepEqual([...doc.querySelectorAll('.flinks a')].map(a=>a.href),
        ['resume-checker/','linkedin-profile/','about/#feedback'].map(p=>github.href+p))
      assert.equal(doc.querySelectorAll('dialog[open]').length,hash==='build'?1:0)
    } finally {w.close()}
  }
})

test('the profile editor keeps unverified skills in prompts and treats applicant text as plain text',()=>{
  const input={role:'Student',bio:'I build tools',work:'Created dashboards',result:'Saved time.',skills:'SQL, C++, sql',target:'C++, SQL, Java, Tableau'}
  const draft=profileDraft(input)
  assert.equal(draft.fields[0],'Student | SQL · C++')
  assert.equal(draft.fields[2],'Created dashboards. Saved time.')
  assert.doesNotMatch(draft.text,/Tableau|Java/)
  assert.match(draft.tips.join(' '),/Java, Tableau/)
  const dom=new JSDOM(read('linkedin-profile/index.html'))
  const {document:doc}=dom.window
  mount(doc)
  assert.ok(doc.querySelector('#copy').disabled)
  doc.querySelector('#example').click()
  assert.equal(doc.querySelector('#example').textContent,'Remove example text')
  const bio=doc.querySelector('#bio')
  bio.value='<img src=x>'
  bio.dispatchEvent(new dom.window.Event('input'))
  doc.querySelector('#example').click()
  assert.equal(doc.querySelector('#role').value,'')
  assert.equal(bio.value,'<img src=x>')
  assert.equal(doc.querySelector('#draft img'),null)
  assert.match(doc.querySelector('#preview1').textContent,/<img src=x>/)
  dom.window.close()
})

test('calendar export preserves local days, folds Unicode, escapes text and excludes private fields',()=>{
  const j={id:'job_01',stage:'Applied',title:'Data, R&D; 📊'.repeat(11),company:'Team\\West\r\nATTENDEE:other',
    next:'2028-02-29',notes:'secret notes',url:'https://private.example',ver:'my-version'}
  const output=calendar([j,{...j,id:'j2',next:'2026-12-31'},{...j,stage:'Closed'},{...j,next:'2027-02-29'}],new Date('2026-12-28T20:20:01Z'))
  assert.ok(output.endsWith('END:VCALENDAR\r\n'))
  assert.ok(output.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
  const text=output.replaceAll('\r\n ','')
  assert.equal(text.split('BEGIN:VEVENT').length,3)
  assert.ok(text.includes('DTSTAMP:20261228T202001Z'))
  assert.ok(text.includes('DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301'))
  assert.ok(text.includes('DTEND;VALUE=DATE:20270101'))
  assert.ok(text.includes('Data\\, R&D\\; 📊'))
  assert.ok(text.includes('Team\\\\West'))
  assert.doesNotMatch(text,/\r\nATTENDEE|private\.example|secret notes|my-version/)
  assert.equal(calendar([{...j,next:''},{...j,id:'bad\r\nID'},{...j,stage:'Closed'}]),'')
})
