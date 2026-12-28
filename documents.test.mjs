import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {JSDOM} from 'jsdom'
import {docx, unzipWord, wordText} from './src/word.mts'
import {extractPdf, pdfText} from './src/pdf.mts'
import {parseFile, importedResume, downloadDoc} from './src/documents.mts'
import {resumeCharacterLimit, pdfPageLimit} from './src/resume-text.mts'

const {window} = new JSDOM()
const original = globalThis.DOMParser
test.before(() => { globalThis.DOMParser = window.DOMParser })
test.after(() => {
  window.close()
  if (original) globalThis.DOMParser = original
  else delete globalThis.DOMParser
})

test('Word reads runs, tabs, manual line breaks and empty paragraphs in document order', () => {
  const xml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body><w:p>
      <w:pPr><w:tabs><w:tab w:val="left" w:pos="500"/></w:tabs></w:pPr>
      <w:r><w:t>Dev</w:t></w:r><w:r><w:t>eloper</w:t><w:tab/><w:t>2026</w:t></w:r>
      <w:r><w:br/><w:t>TypeScript</w:t><w:cr/><w:t>Python &amp; SQL</w:t></w:r>
    </w:p><w:p/><w:p><w:r><w:t>Education</w:t></w:r></w:p></w:body></w:document>`
  assert.equal(wordText(xml), 'Developer\t2026\nTypeScript\nPython & SQL\n\nEducation')
})

test('DOCX export and import preserve Unicode, tabs, spaces and literal markup', async () => {
  const resume = 'Résumé · 東京\t2026\r\n  A & B <C> "D" 💡\n\nQA\rTeam\u0000'
  const bytes = docx(resume)
  assert.match(await unzipWord(bytes), /<w:tab\/>/)
  const file = new File([bytes], 'my.final.Resume.DOCX')
  assert.equal(await parseFile(file), 'Résumé · 東京\t2026\n  A & B <C> "D" 💡\n\nQA\nTeam')
  let message
  downloadDoc('  ', 'empty', value => { message = value })
  assert.match(message, /Enter some text/)
})

test('unreadable Word files get an actionable error, including invalid XML and missing data', async () => {
  for (const xml of ['<document><p></document>', '<!DOCTYPE document><document/>', '<!ENTITY bad "text">', '<html/>']) {
    assert.throws(() => wordText(xml), /Word file/)
  }
  const bytes = docx('Analyst')
  const view = new DataView(bytes.buffer)
  view.setUint32(bytes.length - 6, 0xffffffff, true)
  await assert.rejects(unzipWord(bytes), /Word file/)
  await assert.rejects(parseFile(new File([bytes], 'damaged.docx')), /Could not read this DOCX/)
})

test('TXT decoding preserves a multibyte character across chunks and omits nulls', async () => {
  const file = new File([new Uint8Array(65535), 'é\0 — Skills: Python and TypeScript'], 'résumé.TXT')
  assert.equal(await parseFile(file), 'é — Skills: Python and TypeScript')
})

test('file input accepts 40,000 characters and rejects unreadable or overlong text without truncation', () => {
  const exact = 'one two three four '.padEnd(resumeCharacterLimit, 'a')
  assert.equal(importedResume(exact), exact)
  assert.throws(() => importedResume(exact + 'a'), /40,000/)
  assert.throws(() => importedResume('   No text  '), /No readable text/)
})

function item(str, x, y, hasEOL = false) {
  return {str, transform: [1, 0, 0, 1, x, y], height: 10, width: 10, hasEOL}
}

function taskFor(pages) {
  const events = []
  const doc = {
    numPages: pages.length,
    async getPage(index) {
      events.push('open ' + index)
      return {
        async getTextContent() {
          const items = pages[index - 1]
          if (items instanceof Error) throw items
          return {items}
        },
        cleanup() { events.push('close ' + index) }
      }
    }
  }
  return {events, promise: Promise.resolve(doc), async destroy() { events.push('destroy') }}
}

test('PDF text preserves words, lines and page boundaries and skips structural markers', async () => {
  const task = taskFor([
    [{type: 'beginMarkedContent'}, item('Data', 0, 40), item('Analyst', 16, 40),
     item('Type', 0, 15), item('Script', 10, 15, true)],
    [item('Experience', 0, 30)],
    [item('Education', 0, 30)]
  ])
  assert.equal(await extractPdf(task), 'Data Analyst\nTypeScript\nExperience\nEducation')
  assert.deepEqual(task.events, ['open 1', 'close 1', 'open 2', 'close 2', 'open 3', 'close 3', 'destroy'])
})

test('PDF reader releases pages and stops early on page limits, text limits or errors', async () => {
  const tooMany = taskFor(Array(pdfPageLimit + 1).fill([]))
  await assert.rejects(extractPdf(tooMany), /Too many pages/)
  assert.deepEqual(tooMany.events, ['destroy'])
  const exact = taskFor(Array(pdfPageLimit).fill([item('one', 0, 10)]))
  assert.equal((await extractPdf(exact)).split('\n').length, pdfPageLimit)
  const long = taskFor([[item('x'.repeat(resumeCharacterLimit + 1), 0, 10)], []])
  const text = await extractPdf(long)
  assert.throws(() => importedResume(text), /40,000/)
  assert.deepEqual(long.events, ['open 1', 'close 1', 'destroy'])
  const broken = taskFor([Error('bad page')])
  await assert.rejects(extractPdf(broken), /bad page/)
  assert.deepEqual(broken.events, ['open 1', 'close 1', 'destroy'])
  const failed = taskFor([])
  failed.promise = Promise.reject(Error('locked'))
  await assert.rejects(extractPdf(failed), /locked/)
  assert.deepEqual(failed.events, ['destroy'])
})

test('PDF initialization errors release previously created module URLs', async t => {
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  const module = gzipSync('export default {}').toString('base64')
  await assert.rejects(pdfText(new Uint8Array(), [module, 'bad gzip']), /text-based PDF/)
  assert.equal(revoke.mock.callCount(), 1)
})

test('PDF modules load from the deferred payload even when input arrives before the page finishes', async()=>{
  const {embeddedPdf}=await import('./src/documents.mts')
  let resolveDom, reads=0
  const doc={
    readyState:'loading',
    addEventListener(name,fn){assert.equal(name,'DOMContentLoaded');resolveDom=fn},
    getElementById(id){assert.equal(id,'pdfModules');reads++;return {textContent:'["library","worker"]'}}
  }
  const pending=embeddedPdf(doc)
  assert.equal(reads,0)
  resolveDom()
  assert.deepEqual(await pending,['library','worker'])
  assert.equal(reads,1)
  await assert.rejects(embeddedPdf({readyState:'complete',getElementById:()=>null}),/PDF reader unavailable/)
})

test('the public reader fetches only a pinned local asset and recovers from a failed download', async () => {
  const {embeddedPdf} = await import('./src/documents.mts')
  const integrity = 'sha256-' + 'a'.repeat(43) + '='
  const doc = {readyState:'complete',getElementById:()=>({textContent:JSON.stringify({integrity})})}
  let attempts = 0
  const load = async (url, options) => {
    assert.equal(url, './pdf-reader.json')
    assert.deepEqual({...options, signal:null}, {
      integrity, credentials:'omit', mode:'same-origin', redirect:'error', referrerPolicy:'no-referrer', signal:null
    })
    attempts++
    if (attempts === 1) throw Error('offline')
    if (attempts === 2) return new Response('<html>Missing</html>')
    if (attempts === 3) return Response.json(['invalid'])
    return Response.json(['reader','worker'])
  }
  for (let i=0; i<3; i++) await assert.rejects(embeddedPdf(doc,load), /PDF reader unavailable/)
  assert.deepEqual(await embeddedPdf(doc,load), ['reader','worker'])
  const invalid = {readyState:'complete',getElementById:()=>({textContent:'{"integrity":"unverified"}'})}
  await assert.rejects(embeddedPdf(invalid,load), /PDF reader unavailable/)
  assert.equal(attempts,4)
})
