import {test} from 'node:test'
import assert from 'node:assert/strict'
import {historyLimit,historyState,rememberEdit,stepDraft} from './src/draft-history.mts'

const entry=(text,source='Edited draft')=>({text,source})

test('typing bursts coalesce, while pauses, caret jumps, pastes and applied edits remain distinct',()=>{
  const original=entry('One','Original')
  let doc=rememberEdit(original,entry('One!'),'insertText',4,10)
  doc=rememberEdit(doc,entry('One!!'),'insertText',5,30)
  doc=rememberEdit(doc,entry('AOne!!'),'insertText',1,40)
  doc=rememberEdit(doc,entry('ABOne!!'),'insertText',2,1050)
  doc=rememberEdit(doc,entry('AB C One!!'),'insertFromPaste',5,1060)
  doc=rememberEdit(doc,entry('Finished'))
  assert.equal(rememberEdit(doc,entry('Finished')),doc)
  for(const value of ['AB C One!!','ABOne!!','AOne!!','One!!','One']){
    doc=stepDraft(doc,false)
    assert.equal(doc.text,value)
  }
  assert.deepEqual(doc,original)
  assert.equal(stepDraft(doc,false),undefined)
  assert.equal(stepDraft(doc,true).text,'One!!')
})

test('deletion runs coalesce in both directions and redo is cleared by new typing',()=>{
  let doc=rememberEdit(entry('1234'),entry('123'),'deleteContentBackward',3,1)
  doc=rememberEdit(doc,entry('12'),'deleteContentBackward',2,2)
  doc=rememberEdit(doc,entry('2'),'deleteContentForward',0,3)
  doc=rememberEdit(doc,entry(''),'deleteContentForward',0,4)
  doc=stepDraft(doc,false)
  assert.equal(doc.text,'12')
  doc=stepDraft(doc,false)
  assert.equal(doc.text,'1234')
  doc=stepDraft(doc,true)
  assert.equal(doc.text,'12')
  doc=rememberEdit(doc,entry('new'),'insertText',3,5)
  assert.deepEqual(historyState(doc),{undo:true,redo:false})
  assert.equal(stepDraft(doc,true),undefined)
})

test('draft history is bounded and cannot follow a saved, cloned or unrelated record',()=>{
  let doc=entry('start')
  for(let i=1;i<=historyLimit+5;i++) doc=rememberEdit(doc,entry(String(i)))
  assert.deepEqual(historyState(structuredClone(doc)),{undo:false,redo:false})
  assert.deepEqual(Object.keys(doc).sort(),['source','text'])
  for(let i=0;i<historyLimit;i++) doc=stepDraft(doc,false)
  assert.equal(doc.text,'5')
  assert.equal(stepDraft(doc,false),undefined)
  assert.equal(stepDraft(entry('5'),true),undefined)
})
