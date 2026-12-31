// Audit the generated application in a local DOM. No resume or user data is sent.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {JSDOM, VirtualConsole} from 'jsdom'
import axe from 'axe-core'
import * as claims from '../src/claims.mts'
import * as schedule from '../src/pipeline.mts'
import * as React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'

const html = readFileSync('index.html', 'utf8')
const bootEnd = html.indexOf('<script type="application/json" id="pdfModules">')
assert.ok(bootEnd > 0 && html.indexOf('const HOSTED=false,V=') < bootEnd)
const bootBytes = Buffer.byteLength(html.slice(0, bootEnd))
const compressed = gzipSync(html).length
const tools = readFileSync('career-tools.json', 'utf8')
assert.ok(compressed + gzipSync(tools).length <= 210 * 1024, 'Page and optional tools exceed 210 KiB compressed')
console.log('Bytes through startup script', bootBytes, '· Full page gzip bytes', compressed)
assert.ok(bootBytes <= 560 * 1024, 'Startup HTML and code exceed 560 KiB')
assert.ok(compressed <= 197 * 1024, 'Compressed public page exceeds 197 KiB')
assert.ok(gzipSync(readFileSync('standalone/ResumeMatch.html')).length <= 750 * 1024,
  'Compressed standalone page exceeds 750 KiB')

// jsdom has no layout engine. Check contrast directly on the solid palette pairs.
const pairs = [
  ['ink','rm-canvas'],['secondary','rm-canvas'],['muted','rm-canvas'],
  ['ink','surface'],['secondary','surface'],['muted','surface'],['blue','surface'],
  ['placeholder','field'],['blue','inset'],['btnText','primaryFrom'],['btnText','primaryTo'],
  ...['good','bad','warn','info'].map(tone => [tone,tone+'BG'])
]
function luminance(hex) {
  assert.match(hex, /^#[\da-f]{6}$/i)
  const linear = [1,3,5].map(start => parseInt(hex.slice(start,start+2),16)/255)
    .map(v => v <= 0.04045 ? v/12.92 : ((v + 0.055)/1.055)**2.4)
  return linear[0]*0.2126 + linear[1]*0.7152 + linear[2]*0.0722
}
const themes = readFileSync('src/palette.css','utf8').split(':root[data-theme="dark"]')
assert.equal(themes.length, 2)
for (const [index, theme] of themes.entries()) {
  const tokens = Object.fromEntries([...theme.matchAll(/--([\w-]+):(#[\da-f]{6});/gi)].map(m => [m[1],m[2]]))
  const ratios = pairs.map(([fg,bg]) => {
    const values = [luminance(tokens[fg]),luminance(tokens[bg])]
    const ratio = (Math.max(...values)+0.05)/(Math.min(...values)+0.05)
    assert.ok(ratio >= 4.5, 'Low contrast for ' + fg + ' on ' + bg)
    return ratio
  })
  console.log(index ? 'Dark' : 'Light', 'minimum sampled text contrast', Math.min(...ratios).toFixed(2))
}

const issues = []
const consoleSink = new VirtualConsole()
consoleSink.on('jsdomError', e => {if (e.type !== 'not implemented') issues.push(e.message)})
const dom = new JSDOM(html, {
  url:'https://resume.example/', runScripts:'outside-only', pretendToBeVisual:true, virtualConsole:consoleSink
})
const {window:w} = dom
const doc = w.document
Object.assign(w, {
  structuredClone, TextEncoder, TextDecoder, Response, AbortSignal,
  matchMedia: q => ({matches:q.includes('reduced-motion'), addEventListener(){}}),
  scrollTo(){},
  fetch: async url => {
    assert.equal(url, './firebase.web.json')
    return Response.json({})
  }
})
w.HTMLDialogElement.prototype.showModal = function(){this.open = true}
w.HTMLDialogElement.prototype.close = function(){this.open = false}
const click = async selector => {
  const el = doc.querySelector(selector)
  assert.ok(el, 'Missing control ' + selector)
  el.click()
  await new Promise(setImmediate)
}
async function check(label, selector) {
  assert.ok(doc.querySelector(selector), 'Missing view ' + label)
  assert.equal(doc.querySelectorAll('svg.i:empty').length,0,'Missing icon in '+label)
  const results = await w.axe.run(doc, {
    runOnly: {type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
    rules:{'color-contrast':{enabled:false}}
  })
  console.log(label, results.passes.length, 'automated checks passed,', results.violations.length, 'violations')
  for(const row of results.violations) issues.push(label+' '+row.id+' '+row.nodes.map(n=>n.target.join(' ')).join(', '))
}
try {
  const heading = doc.querySelector('main h1').textContent
  const subtitle = doc.querySelector('main .hero p').textContent
  const title = doc.title
  for (const script of doc.querySelectorAll('script:not([type])')) w.eval(script.textContent)
  await new Promise(setImmediate)
  assert.equal(doc.title, title)
  assert.equal(doc.querySelectorAll('main h1').length, 1)
  assert.equal(doc.querySelector('main h1').textContent, heading)
  assert.equal(doc.querySelector('main .hero p').textContent, subtitle)
  w.eval(axe.source)
  assert.equal(doc.querySelector('.skipLink').hash, '#root')
  assert.ok(doc.querySelector('#workspaceStyle')?.content.querySelector('style'))
  await check('Scanner','#job')
  await click('#signIn')
  await check('Sign in','dialog[open] #accountForm')
  await click('#switchAuth')
  await check('Create profile','dialog[open] #authPass[autocomplete="new-password"]')
  await click('dialog [data-act="close"]')
  await click('[data-act="builder"]')
  await check('Resume builder','dialog[open] .builder')
  assert.equal(doc.querySelectorAll('.templateChoices button').length,5)
  await click('.templateChoices button:last-child')
  assert.equal(doc.querySelector('.paperPreview div').style.textAlign,'center')
  assert.ok(doc.querySelector('.builderFooter .link').disabled)
  await click('dialog [data-act="close"]')
  await click('[data-act="demo"]')
  assert.equal(doc.querySelector('#workspaceStyle'),null)
  assert.ok(doc.querySelector('#finish').previousElementSibling.textContent.includes('.compareMeasures'))
  await check('Match report','.report')
  await click('.coverage summary')
  await click('.coverage button')
  await check('Evidence map','.coverage button[aria-pressed=true]')
  await click('.coverage button[aria-pressed=true]')
  await click('[data-act="readiness"]')
  await check('Application checklist','dialog[open] .readiness')
  assert.match(doc.querySelector('.readySummary').textContent,/No cover letter/)
  await click('dialog [data-act="close"]')
  await click('.evidenceFilters button:nth-of-type(2)')
  await check('Required qualifications','.priority.Required')
  await click('#matchReport [data-act="tab"][data-value="1"]')
  await click('#matchReport button.chip')
  await check('Skill evidence','#skillEvidence')
  await click('[data-act="tool"][data-value="rewrite"]')
  await check('Resume review','#draft')
  await click('[data-act="format"]')
  await check('Resume format','dialog[open] .formatDialog')
  await click('.templateChoices button:nth-child(3)')
  await click('.formatDialog .primary')
  w.print=()=>{}
  await click('[data-act="printDraft"]')
  assert.equal(doc.querySelector('#print .resumePaper div').style.color,'rgb(80, 66, 152)')
  assert.equal(doc.querySelector('#print .resumePaper div').textContent,doc.querySelector('#draft').value.split('\n')[0])
  w.dispatchEvent(new w.Event('afterprint'))
  await click('.feedback .toggleGroup button:last-child')
  await check('Live changes','.liveComparison')
  await click('[data-act="tool"][data-value="letter"]')
  await click('[data-act="readiness"]')
  await check('Application download','dialog[open] .applicationDownload')
  await click('dialog [data-act="close"]')
  await click('[data-act="tool"][data-value="interview"]')
  await click('[data-act="practice"]')
  await check('Mock interview','dialog[open] #answer')
  await click('dialog [data-act="close"]')
  await click('nav [data-value="dashboard"]')
  await check('Dashboard','.stageChart')
  await click('nav [data-value="jobs"]')
  await check('Job tracker','nav [data-value="jobs"][aria-current]')
  await click('[data-act="manualJob"]')
  await check('Add job','dialog[open] #entry')
  doc.querySelector('#jt').value='Product designer'
  doc.querySelector('#entry').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}))
  await check('Job list with export','.jobView select')
  await click('[data-act="jobView"][data-value="board"]')
  await check('Job board','.lane .boardCard')
  await click('nav [data-value="history"]')
  await check('Versions','nav [data-value="history"][aria-current]')
  await click('[data-act="save"]')
  doc.querySelector('#saveVer').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}))
  await click('[data-act="renameV"]')
  await check('Rename version','dialog[open] #versionName')
  await click('dialog [data-act="close"]')
  await click('[data-act="compareVersions"]')
  for (let i=0;i<10 && !doc.querySelector('.versionCompare .compareMeasures');i++) await new Promise(setImmediate)
  await check('Version comparison','dialog[open] .versionCompare .compareMeasures')
  await click('dialog [data-act="close"]')
  await click('header [data-act="profile"]')
  await check('Settings','dialog.settings[open] .accountSummary')
  await click('dialog [data-act="appearance"]')
  await check('Settings appearance','dialog.settings[open] .fullModes')
  await click('dialog .sheetBack')
  await click('dialog [data-act="help"]')
  await check('Settings help','dialog.settings[open] summary')
  await click('dialog [data-act="licenses"]')
  await click('dialog .sheetBack')
  assert.equal(doc.activeElement.dataset.act,'licenses')
  await click('dialog .sheetBack')
  assert.equal(doc.activeElement.dataset.act,'help')
  await click('[data-act="security"]')
  await check('Security and data','dialog[open] #backupFile')
  // jsdom cannot import a browser Blob URL. Use the exact packaged module
  // and its rendered markup for the optional sheets.
  const source = JSON.parse(tools)
  const {createTools} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
  const Career = createTools(React,claims,schedule)
  const sheet = doc.querySelector('dialog')
  for (const [mode,title] of [['lab','Match Lab'],['follow','Draft a follow-up'],['schedule','Follow-ups'],['offers','Compare offers']]) {
    const props = {mode,cache:{},versions:[],jobs:[],resume:'',job:'',name:''}
    if(mode==='schedule') Object.assign(props,{today:()=>'2026-12-29',formatDate:d=>d,
      jobs:[{id:'1',stage:'Applied',title:'Analyst',company:'Sample',next:'2026-12-30'}]})
    sheet.innerHTML = '<h2 id="dlgTitle">'+title+'</h2>'+renderToStaticMarkup(React.createElement(Career,props))
    if(mode==='schedule') sheet.querySelector('details').open=true
    await check(title,'dialog[open] .career')
  }
  assert.deepEqual(issues, [])
} finally { w.close() }
