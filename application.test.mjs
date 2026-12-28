import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {appearance, loadAppearance, saveAppearance, presets, resumeLines} from './src/resume-style.mts'
import {applicationChecks} from './src/readiness.mts'
import {docx,unzipWord,wordText} from './src/word.mts'
import {layouts,composeResume} from './src/builder.mts'

const application = {
  resume:'Ana Lee\nana+work@example.org • (818) 555-0100\n\nEXPERIENCE\nBuilt web apps at Arbor.',
  company:'Pine Tech',postingCompany:'Pine Tech',hasJob:true
}

test('the checklist is optional, checks actual draft text and leaves an absent letter absent',()=>{
  const clean=applicationChecks(application)
  assert.ok(clean.every(item=>item.pass))
  assert.ok(!clean.some(item=>item.target==='letter'))
  const untargeted=applicationChecks({...application,hasJob:false,company:'',resume:'Only a name'})
  assert.ok(!untargeted.some(item=>item.target==='company'))
  assert.match(untargeted.find(item=>item.label==='Contact details').message,/email address and phone number/)
  assert.ok(!untargeted.find(item=>item.label==='Resume length').pass)
  const dates=applicationChecks({...application,resume:'Analyst 01.2022 - 11.2025\nana@example.org'})
  assert.equal(dates.find(x=>x.label==='Contact details').message,'Check your phone number.')
  const draft=applicationChecks({...application,letter:' '})
  assert.ok(draft.some(item=>item.target==='letter' && !item.pass))
})

test('unfinished markers link to exact offsets in the correct document, including after emoji',()=>{
  for (const text of ['[Your Name]','{{Role}}','TODO','[Company Name]','TBD','<email>','[insert number]']) {
    for (const key of ['resume','letter']){
      const content = '📝 My draft for Pine Tech\n'+text+'.'
      const item = applicationChecks({...application,[key]:content}).find(x=>x.message.startsWith('Replace'))
      assert.equal(item.target,key==='resume'?'rewrite':'letter')
      assert.equal(content.slice(item.start,item.end),text)
    }
  }
  assert.ok(applicationChecks({...application,letter:'Pine Tech [2026]'}).every(item=>item.pass))
})

test('company checks distinguish recipients from work history, similar names and generic greetings',()=>{
  const letter='Dear Arbor hiring team,\nI’m applying for a role at Pine Tech. Previously I worked for Arbor.'
  const recipient=applicationChecks({...application,letter}).find(item=>item.label==='Letter recipient')
  assert.equal(recipient.pass,false)
  assert.equal(letter.slice(recipient.start,recipient.end),'Arbor')
  for(const letter of ['Dear Pine Tech hiring team,\nI’m applying for the role at Arbor.','Dear Hiring Team,\nI like Pine Technology.']){
    assert.ok(applicationChecks({...application,letter}).some(x=>x.target==='letter'&&!x.pass))
  }
  assert.ok(applicationChecks({...application,letter:'Dear Hiring Team,\nI’m applying for a role at PINE TECH. I worked for Arbor.'}).every(x=>x.pass))
  assert.ok(applicationChecks({...application,company:'Example.io',postingCompany:'Example.io',letter:'I am applying for a role at Example.io.'}).every(x=>x.pass))
  assert.ok(applicationChecks({...application,company:'Arbor'}).some(x=>x.target==='company'&&!x.pass))
  assert.ok(applicationChecks({...application,company:''}).some(x=>x.target==='company'&&!x.pass))
  assert.ok(applicationChecks({...application,resume:'Applying for a role at Arbor.\n'+application.resume}).some(x=>x.label==='Resume target'&&!x.pass))
})

test('five builder presets preserve all supplied content once and use the requested section order',()=>{
  const fields=Object.fromEntries(layouts.Professional.map(name=>[name,'Real '+name]))
  const first={Professional:'experience',Student:'education','Skills first':'skills',Projects:'projects',Executive:'experience'}
  for(const layout of Object.keys(layouts)){
    const parts=composeResume({name:'Lee',contact:'',...fields},layout).split('\n\n')
    assert.equal(parts[2].split('\n')[0],first[layout].toUpperCase())
    assert.deepEqual(parts.slice(1).map(p=>p.split('\n')[1]).sort(),Object.values(fields).sort())
    assert.equal(presets[layout].design,layout)
  }
})

test('Word exports honor preview settings and round-trip literal text, headings and whitespace',async()=>{
  const {window}=new JSDOM()
  const before=globalThis.DOMParser
  globalThis.DOMParser=window.DOMParser
  try{
    const text = application.resume+'\nA & B <C> \t测试'
    const xmls=new Set()
    for(const style of Object.values(presets)){
      const xml=await unzipWord(docx(text,style))
      assert.equal(wordText(xml),text)
      xmls.add(xml)
      const lines=resumeLines(text,style)
      assert.equal(lines[3].bold,true)
      assert.ok(xml.includes('w:ascii="'+style.font+'"'))
      assert.ok(xml.includes('w:line="'+Math.round(240*lines[0].height)+'"'))
      assert.ok(xml.includes('w:color w:val="'+lines[0].color.slice(1)+'"'))
      assert.equal(xml.includes('<w:jc w:val="center"/>'),lines[0].center)
      assert.equal(xml.includes('<w:pBdr>'),lines.some(l=>l.rule))
    }
    assert.equal(xmls.size,5)
    const custom=await unzipWord(docx(text,{...presets.Professional,font:'Georgia',size:12,accent:'Teal',density:'Relaxed'}))
    for(const property of ['w:ascii="Georgia"','w:sz w:val="24"','w:line="360"','w:color w:val="00665e"'])assert.ok(custom.includes(property))
  } finally {
    window.close()
    if(before)globalThis.DOMParser=before
    else delete globalThis.DOMParser
  }
})

test('invalid device preferences fall back safely and cannot inject XML or store resume text', async()=>{
  const invalid={font:'"><xml/>',size:99,design:'__proto__',density:'unknown',accent:'constructor',text:'private'}
  assert.deepEqual(appearance(invalid),presets.Professional)
  assert.ok(!(await unzipWord(docx('Name',invalid))).includes('<xml/>'))
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  let saved
  try {
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem(){return saved},setItem(_,value){saved=value}
    }})
    assert.ok(saveAppearance({...presets.Student,text:'private'}))
    assert.equal(saved.includes('private'),false)
    assert.deepEqual(loadAppearance(),presets.Student)
    saved='{broken'
    assert.deepEqual(loadAppearance(),presets.Professional)
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('unavailable')}})
    assert.equal(saveAppearance(presets.Student),false)
    assert.deepEqual(loadAppearance(),presets.Professional)
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  }
})
