import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'

import {buildSync} from 'esbuild'

// Mirror scripts/assemble.mjs with a stub page to test current Worker source
// without requiring a build, credentials or a live service.
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const source=buildSync({
 entryPoints:['src/server.mts'], bundle:true, write:false, format:'esm',
 platform:'browser', target:'es2022',
 define:{HTML:JSON.stringify('<title>ResumeMatch</title>')}
}).outputFiles[0].text
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const origin='https://resume.example'
const sample={tool:'letter',text:'Fictional application'}
const sha=value=>createHash('sha256').update(value).digest('hex')
function api(env,path='write',body=sample,id='user',extra={}){
 const headers={origin,'content-type':'application/json',...extra}
 if(id)headers['oai-authenticated-user-id']=id
 return worker.fetch(new Request(origin+'/api/'+path,{method:'POST',headers,body:JSON.stringify(body)}),env)
}
function database(t){
 const sqlite=new DatabaseSync(':memory:')
 t.after(()=>sqlite.close())
 for(const file of readdirSync(new URL('drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort()){
  sqlite.exec(read('drizzle/'+file))
 }
 return {sqlite,prepare:sql=>({bind:(...args)=>({first:()=>sqlite.prepare(sql).get(...args)})})}
}

test('Worker serves the app and only accepts account or writing requests',async t=>{
 const response=await worker.fetch(new Request(origin))
 assert.equal(response.status,200)
 assert.match(await response.text(),/ResumeMatch/)
 assert.equal((await worker.fetch(new Request(origin,{method:'HEAD'}))).body,null)
 const external=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected network call')})
 for(const path of ['checkout','portal','bogus'])assert.equal((await api({},path)).status,404)
 assert.equal(external.mock.callCount(),0)
})

test('Account data depends only on host identity and cloud availability',async t=>{
 const DB=database(t),AI={run:async()=>({response:'draft'})}
 const env={DB,AI}
 const email='fictional@example.org'
 const headers={'oai-authenticated-user-email':email}
 const guest=await api(env,'account',{owner:'ignored',signed:true},'',headers)
 assert.deepEqual(await guest.json(),{signed:false,owner:null,email:'',cloud:false})
 assert.equal(guest.headers.get('cache-control'),'no-store')
 const signed=await api(env,'account',{},'alice',headers)
 assert.deepEqual(await signed.json(),{signed:true,owner:sha('alice'),email,cloud:true})
 const other=await api({},'account',{},'bob')
 assert.deepEqual(await other.json(),{signed:true,owner:sha('bob'),email:'',cloud:false})
 assert.equal(DB.sqlite.prepare('SELECT count(*) AS n FROM quotas').get().n,0)
 for(const missing of [{},{AI},{DB},{DB,AI:{}},{DB,CF_ACCOUNT_ID:'sample'}]){
  const response=await api(missing)
  assert.equal(response.status,503)
  assert.match((await response.json()).error,/local draft/)
 }
})

test('Untrusted or malformed requests never consume cloud capacity',async t=>{
 const DB=database(t),run=t.mock.fn(),env={DB,AI:{run}}
 assert.equal((await api(env,'write',{...sample,signed:true},'')).status,401)
 for(const headers of [{origin:'https://example.org'},{origin:''},{'content-type':'text/plain'}]){
  assert.equal((await api(env,'write',sample,'user',headers)).status,403)
 }
 for(const body of [null,[],{}, {tool:'other',text:'one'}, {tool:['letter'],text:'one'},
  {tool:'constructor',text:'one'}, {...sample,text:'  '},{...sample,text:'é'.repeat(9001)}]){
  assert.equal((await api(env,'write',body)).status,400)
 }
 assert.equal((await api(env,'write',{...sample,text:'é'.repeat(32000)})).status,413)
 assert.equal(run.mock.callCount(),0)
 assert.equal(DB.sqlite.prepare('SELECT count(*) AS n FROM quotas').get().n,0)
})

test('Every writing tool works for a signed-in user and sends only reviewed input',async t=>{
 const run=t.mock.fn(async()=>({response:'Edited draft'}))
 const env={DB:database(t),AI:{run}}
 for(const tool of ['letter','interview','rewrite','improve']){
  const result=await api(env,'write',{...sample,tool,notes:'Do not send this'})
  assert.deepEqual(await result.json(),{text:'Edited draft'})
 }
 assert.equal(run.mock.callCount(),4)
 const prompts=new Set()
 for(const call of run.mock.calls){
  const [model,input]=call.arguments
  assert.match(model,/^@cf\//)
  assert.deepEqual(input.messages[1],{role:'user',content:sample.text})
  assert.equal(input.messages.length,2)
  assert.doesNotMatch(JSON.stringify(input),/Do not send this/)
  assert.equal(input.max_completion_tokens,1050)
  prompts.add(input.messages[0].content)
 }
 assert.equal(prompts.size,4)
})

test('Daily limits allow five per owner, forty total, then reset on a new UTC day',async t=>{
 const DB=database(t),run=t.mock.fn(async()=>({response:'Draft'})),env={DB,AI:{run}}
 for(let i=0;i<8;i++){
  for(let n=0;n<5;n++)assert.equal((await api(env,'write',sample,'owner'+i)).status,200)
  assert.equal((await api(env,'write',sample,'owner'+i)).status,429)
 }
 assert.equal((await api(env,'write',sample,'new-owner')).status,429)
 assert.equal(run.mock.callCount(),40)
 DB.sqlite.exec("UPDATE quotas SET day='2001-01-01'")
 assert.equal((await api(env,'write',sample,'owner0')).status,200)
 assert.equal(run.mock.callCount(),41)
})

test('Provider and counter failures preserve the draft and do not disclose details',async t=>{
 const DB=database(t),fail=()=>{throw Error('Private provider detail')}
 const run=t.mock.fn(async()=>({response:'Draft'}))
 const broken=await api({DB:{prepare:fail},AI:{run}})
 assert.equal(broken.status,503)
 assert.equal(run.mock.callCount(),0)
 const failed=await api({DB,AI:{run:fail}})
 assert.equal(failed.status,503)
 const error=(await failed.json()).error
 assert.match(error,/local draft/)
 assert.doesNotMatch(error,/Private provider detail/)
 assert.equal((await api({DB,AI:{run:async()=>({response:' '})}})).status,502)
 const rest={DB,CF_ACCOUNT_ID:'mock',CF_AI_TOKEN:'fixture'}
 const upstream=t.mock.method(globalThis,'fetch',async()=>Response.json({result:{choices:[{message:{content:'REST draft'}}]}}))
 assert.deepEqual(await (await api(rest)).json(),{text:'REST draft'})
 const [url,options]=upstream.mock.calls[0].arguments
 assert.match(url,/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/mock\/ai\/run\//)
 assert.equal(options.redirect,'error')
 assert.equal(JSON.parse(options.body).messages[1].content,sample.text)
 upstream.mock.mockImplementation(async()=>new Response('Private provider detail',{status:500}))
 assert.equal((await api(rest)).status,503)
})
