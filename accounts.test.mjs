import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {deviceAccounts,localAccountId,availableVault} from './src/device-accounts.mts'
import {firebaseAccounts,firebaseWorkspace} from './src/firebase-accounts.mts'
import {blankWorkspace,checkWorkspace} from './src/workspace-data.mts'

const credentials={email:'casey@example.org',password:'example test passphrase 82'}
const job={id:'job_71',title:'Designer',company:'Paper',stage:'Applied',date:'2026-02-05',url:'https://example.org/123',notes:'Contact Avery'}
const version={id:'v_1',name:'Designer',date:'2026-02-09',r:'My unshared resume',j:'Example JD',score:88,details:{company:'Paper'},drafts:{letter:{text:'Private draft',source:'Edited draft'}}}
const example={jobs:[job],ver:[version]}
function localProvider(){
 const table=new Map()
 const provider=deviceAccounts(async()=>async(key,change)=>{
  const value=structuredClone(table.get(key))
  if(change){
   const next=change(value)
   if(next===null)table.delete(key)
   else if(next!==undefined)table.set(key,structuredClone(next))
  }
  return value
 })
 return {provider,table}
}
test('local profile encrypts jobs, resumes, drafts and email, and a new IV is generated on every save',async()=>{
 const {provider,table}=localProvider()
 const user=await provider.authenticate({...credentials,create:true})
 const before=table.get(user.id)
 assert.equal(await provider.resume(),null)
 await user.save(example)
 const record=table.get(user.id)
 assert.notDeepEqual(record.iv,before.iv)
 assert.deepEqual(Object.keys(record).sort(),['ciphertext','id','iv','rev','salt'])
 for(const str of [credentials.email,credentials.password,version.r,version.drafts.letter.text,job.notes]){
  assert.ok(!Buffer.from(record.ciphertext).includes(Buffer.from(str)))
  assert.ok(!JSON.stringify(record).includes(str))
 }
 await user.logout()
 const again=await provider.authenticate({...credentials,email:'  CASEY@EXAMPLE.ORG  '})
 assert.deepEqual(again.initial,example)
 await again.save(blankWorkspace());assert.deepEqual(await again.load(),blankWorkspace())
})
test('wrong password, missing user, duplicates and altered data never unlock a profile',async()=>{
 const {provider,table}=localProvider()
 await assert.rejects(provider.authenticate({...credentials,create:true,password:'short'}),/weak/)
 const user=await provider.authenticate({...credentials,create:true})
 await assert.rejects(provider.authenticate({...credentials,create:true}),/duplicate/)
 await assert.rejects(provider.authenticate({...credentials,email:'else@example.org'}),/wrong-login/)
 await assert.rejects(provider.authenticate({...credentials,password:'incorrect test password'}),/wrong-login/)
 const record=table.get(user.id)
 new Uint8Array(record.ciphertext)[0]^=8
 await assert.rejects(provider.authenticate(credentials),/wrong-login/)
})
test('device accounts are isolated and opt-in unlock expires or is removed on sign-out',async()=>{
 const {provider,table}=localProvider()
 const first=await provider.authenticate({...credentials,create:true,remember:true})
 await first.save(example)
 const saved=table.get('remembered')
 assert.equal(saved.key.extractable,false)
 assert.equal((await provider.resume()).email,credentials.email)
 await first.logout()
 assert.equal(await provider.resume(),null)
 const second=await provider.authenticate({...credentials,create:true,email:'other@example.org',remember:true})
 assert.notEqual(first.id,second.id)
 assert.deepEqual(second.initial,blankWorkspace())
 table.get('remembered').expires=Date.now()-1
 assert.equal(await provider.resume(),null)
 assert.equal(table.has('remembered'),false)
 assert.deepEqual((await provider.authenticate(credentials)).initial,example)
})
test('two browser windows cannot silently overwrite each other’s saved versions',async()=>{
 const {provider}=localProvider()
 const first=await provider.authenticate({...credentials,create:true})
 const second=await provider.authenticate(credentials)
 await first.save(example)
 await assert.rejects(second.save(blankWorkspace()),/conflict/)
 await assert.rejects(second.load(()=>false),/stale-refresh/)
 await assert.rejects(second.save(blankWorkspace()),/conflict/)
 assert.deepEqual(await second.load(),example)
 await second.save(blankWorkspace())
 assert.deepEqual(await first.load(),blankWorkspace())
})
test('encrypted fallback works without IndexedDB and will not serialize a remembered key',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 const data=new Map()
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},configurable:true})
 try{
  const provider=deviceAccounts(availableVault)
  await assert.rejects(provider.authenticate({...credentials,remember:true,create:true}),/remember-unavailable/)
  const first=await provider.authenticate({...credentials,create:true})
  await first.save({...example,ver:[{...version,r:'ø☘'.repeat(17500)}]})
  assert.equal((await first.load()).ver[0].r,'ø☘'.repeat(17500))
  const saved=data.get('rm4:vault:'+await localAccountId(credentials.email))
  assert.ok(saved&&!saved.includes('Private draft')&&!saved.includes(credentials.password))
  await first.logout()
  assert.equal((await provider.authenticate(credentials)).initial.jobs[0].notes,job.notes)
 }finally{
  if(previous===undefined)delete globalThis.localStorage
  else Object.defineProperty(globalThis,'localStorage',previous)
 }
})
function cloudHarness(){
 const server=new Map(),calls=[]
 const id={emailVerified:true,uid:'test-user',email:'owner@example.org'}
 const auth={currentUser:null,async authStateReady(){},async signOut(){auth.currentUser=null;calls.push('out')}}
 const snapshot=key=>({id:key.split('/').pop(),data:()=>structuredClone(server.get(key))})
 const fs={
  getFirestore:()=>({}),
  collection:(db,...parts)=>parts.join('/')+'/',
  doc:(col,id)=>col+id,
  getDocsFromServer:async col=>({docs:[...server.keys()].filter(k=>k.startsWith(col)).map(snapshot)}),
  runTransaction:async(db,op)=>{
   const writes=[]
   await op({get:async key=>snapshot(key),set:(key,value)=>writes.push(()=>server.set(key,structuredClone(value))),delete:key=>writes.push(()=>server.delete(key))})
   for(const commit of writes)commit()
  }
 }
 const connect=async verified=>{
  auth.currentUser={...id,emailVerified:verified}
  return {user:auth.currentUser}
 }
 const fa={
  getAuth:()=>auth,
  browserLocalPersistence:'remember',browserSessionPersistence:'session',
  setPersistence:async(a,p)=>calls.push(p),
  GoogleAuthProvider:class{setCustomParameters(o){assert.equal(o.prompt,'select_account')}},
  signInWithPopup:(a,p)=>{assert.ok(p instanceof fa.GoogleAuthProvider);calls.push('popup');return connect(true)},
  createUserWithEmailAndPassword:()=>connect(false),sendEmailVerification:async()=>calls.push('verify'),
  signInWithEmailAndPassword:()=>connect(id.emailVerified),
  sendPasswordResetEmail:async(a,email)=>calls.push('reset '+email),
  onAuthStateChanged:(a,fn)=>fn(a.currentUser)
 }
 return {server,calls,id,auth,fs,fa,modules:[{initializeApp:()=>({})},fa,fs]}
}
test('Firebase adapter uses real provider interfaces for verification, reset, email login, Google and logout',async()=>{
 const {modules,calls,id}=cloudHarness()
 const provider=await firebaseAccounts({},modules)
 assert.equal(await provider.resume(),null)
 await assert.rejects(provider.authenticate({...credentials,create:true}),/sent-verification/)
 assert.deepEqual(calls.slice(-2),['verify','out'])
 await provider.reset(credentials.email)
 assert.ok(calls.includes('reset '+credentials.email))
 id.emailVerified=false
 await assert.rejects(provider.authenticate(credentials),/verify-first/)
 assert.equal(await provider.resume(),null)
 await provider.resend(credentials.email,credentials.password)
 assert.deepEqual(calls.slice(-2),['verify','out'])
 id.emailVerified=true
 const user=await provider.authenticate(credentials)
 await user.save(example);await user.logout()
 const g=await provider.google(true)
 assert.ok(calls.includes('popup')&&calls.includes('remember')&&calls.includes('session'))
 assert.deepEqual(g.initial,example)
 assert.deepEqual((await provider.resume()).initial,example)
 await g.logout();assert.equal(await provider.resume(),null)
})
test('email delivery failure keeps the account recoverable and never opens its workspace',async()=>{
 const {modules,fa,auth,id,calls}=cloudHarness()
 const provider=await firebaseAccounts({},modules)
 const send=fa.sendEmailVerification
 const offline=Object.assign(Error('offline'),{code:'auth/network-request-failed'})
 fa.sendEmailVerification=async()=>{throw offline}
 await assert.rejects(provider.authenticate({...credentials,create:true}),e=>e.message==='verification-unsent'&&e.cause===offline)
 assert.equal(auth.currentUser,null)
 id.emailVerified=false
 await assert.rejects(provider.resend(credentials.email,credentials.password),offline)
 assert.equal(auth.currentUser,null)
 fa.sendEmailVerification=send
 assert.equal(await provider.resend(credentials.email,credentials.password),true)
 id.emailVerified=true
 assert.equal(await provider.resend(credentials.email,credentials.password),false)
 assert.equal(calls.filter(v=>v==='verify').length,1)
 assert.equal(auth.currentUser,null)
})
test('password reset conceals unknown addresses but surfaces service failures',async()=>{
 const {modules,fa}=cloudHarness()
 const provider=await firebaseAccounts({},modules)
 const response=await provider.reset(credentials.email)
 fa.sendPasswordResetEmail=async()=>{throw Object.assign(Error('unknown'),{code:'auth/user-not-found'})}
 assert.equal(await provider.reset('missing@example.org'),response)
 fa.sendPasswordResetEmail=async()=>{throw Object.assign(Error('offline'),{code:'auth/network-request-failed'})}
 await assert.rejects(provider.reset(credentials.email),/offline/)
})
test('a late sign-in or sign-out cannot sign another cloud account out',async()=>{
 const {modules,auth,id,fs}=cloudHarness()
 const provider=await firebaseAccounts({},modules)
 const first=await provider.authenticate(credentials)
 const other={...id,uid:'second',email:'other@example.org'}
 fs.getDocsFromServer=async()=>{auth.currentUser=other;return {docs:[]}}
 await assert.rejects(provider.resume(),/expired/)
 assert.equal(auth.currentUser,other)
 await first.logout()
 assert.equal(auth.currentUser,other)
})
test('a discarded refresh does not authorize a stale write over another device’s edit',async()=>{
 const {auth,id,fs}=cloudHarness()
 auth.currentUser=id
 const first=firebaseWorkspace(auth,id,{},fs),other=firebaseWorkspace(auth,id,{},fs)
 await first.save(example)
 await other.load()
 await other.save({...example,jobs:[{...job,stage:'Interview'}]})
 await assert.rejects(first.load(()=>false),/stale-refresh/)
 await assert.rejects(first.save({...example,jobs:[{...job,stage:'Offer'}]}),/conflict/)
 assert.equal((await first.load()).jobs[0].stage,'Interview')
})
test('cloud copy rejects other users, keeps unrelated changes and detects stale edits and deletions',async()=>{
 const {auth,id,fs,server}=cloudHarness()
 auth.currentUser=id
 const first=firebaseWorkspace(auth,id,{},fs),second=firebaseWorkspace(auth,id,{},fs)
 await first.load();await first.save(example)
 assert.equal(server.size,2)
 assert.equal([...server.keys()][0],'resumeMatchUsers/test-user/records/jobs-job_71')
 assert.deepEqual(await second.load(),example)
 await first.save({...example,jobs:[{...job,stage:'Offer'}]})
 await assert.rejects(second.save({...example,jobs:[]}),/conflict/)
 await second.save({...example,ver:[]})
 assert.equal((await first.load()).jobs[0].stage,'Offer')
 const other={...id,uid:'second'}
 auth.currentUser=other
 assert.deepEqual(await firebaseWorkspace(auth,other,{},fs).load(),blankWorkspace())
 await assert.rejects(first.save(blankWorkspace()),/expired/)
 auth.currentUser=id
 await first.save(blankWorkspace())
 assert.equal(server.size,0)
})
test('invalid row paths, duplicate IDs and injected score markup are rejected',()=>{
 for(const bad of [{...job,id:'../outside'},{...job,score:'<svg>'},{...job,id:4}]){
  assert.throws(()=>checkWorkspace({...example,jobs:[bad]}),/invalid-data/)
 }
 assert.throws(()=>checkWorkspace({...example,jobs:[job,job]}),/invalid-data/)
 const rules=readFileSync('firestore.rules','utf8')
 assert.match(rules,/request\.auth\.uid == uid/)
 assert.match(rules,/request\.auth\.token\.email_verified == true/)
 assert.doesNotMatch(rules,/allow .*if true;/)
})


test('Firebase names use the verified profile only and survive resume, refresh and removal',async()=>{
 const {modules,id,fa,auth,server}=cloudHarness()
 id.displayName='Sam Avery'
 const updates=[]
 fa.updateProfile=async(user,fields)=>{
  assert.equal(user,auth.currentUser)
  updates.push(fields)
  Object.assign(user,fields)
 }
 const provider=await firebaseAccounts({},modules)
 const user=await provider.google(true)
 assert.equal(user.displayName,'Sam Avery')
 await user.setDisplayName('  Zoë   O’Neil  ')
 assert.equal((await provider.resume()).displayName,'Zoë O’Neil')
 fa.reload=async user=>{user.displayName='王 小明'}
 await user.refreshName()
 assert.equal(user.displayName,'王 小明')
 await user.setDisplayName('')
 assert.equal(user.displayName,'')
 await assert.rejects(user.setDisplayName('<b>name</b>'),/invalid-name/)
 auth.currentUser.emailVerified=false
 await assert.rejects(user.setDisplayName('No'),/expired/)
 auth.currentUser={uid:'other',emailVerified:true}
 await assert.rejects(user.setDisplayName('Wrong user'),/expired/)
 assert.deepEqual(updates,[{displayName:'Zoë O’Neil'},{displayName:null}])
 assert.equal(server.size,0)
})
test('device name is encrypted, restored and protected against a stale rename',async()=>{
 const {provider,table}=localProvider()
 const user=await provider.authenticate({...credentials,create:true,remember:true})
 await user.save({...example,displayName:'Casey Name'})
 const record=table.get(user.id)
 assert.equal(JSON.stringify(record).includes('Casey Name'),false)
 assert.equal(Buffer.from(record.ciphertext).includes('Casey Name'),false)
 const second=await provider.resume()
 assert.equal(second.initial.displayName,'Casey Name')
 await second.save({...example,displayName:'Updated'})
 await assert.rejects(user.save({...example,displayName:'Stale'}),/conflict/)
 assert.deepEqual((await provider.authenticate(credentials)).initial,{...example,displayName:'Updated'})
})

test('a malformed workspace cannot replace a saved device profile',async()=>{
 const {provider,table}=localProvider()
 const account=await provider.authenticate({...credentials,create:true})
 await account.save(example)
 const before=structuredClone(table.get(account.id))
 for(const bad of [
  {...example,jobs:[{...job,notes:{text:'not a string'}}]},
  {...example,ver:[{...version,drafts:[]}]},
  {...example,ver:[{...version,drafts:{rewrite:{text:'no source'}}}]},
  {...example,ver:[{...version,details:{company:3}}]},
  {...example,ver:[{...version,remember:'false'}]}
 ])await assert.rejects(account.save(bad),/invalid-data/)
 assert.deepEqual(table.get(account.id),before)
 assert.deepEqual(await account.load(),example)
})

test('a damaged cloud refresh keeps the prior conflict check and can recover',async()=>{
 const {auth,id,server,fs,fa}=cloudHarness()
 auth.currentUser=id
 const account=firebaseWorkspace(auth,id,{},fs,fa)
 await account.save(example)
 const path='resumeMatchUsers/test-user/records/jobs-'+job.id
 const saved=server.get(path)
 for(const bad of [
  {...saved,kind:'other'}, {...saved,rank:-1}, {...saved,payload:'{'},
  {...saved,payload:JSON.stringify({...job,id:'other'})},
  {...saved,payload:JSON.stringify({...job,stage:42})}
 ]){
  server.set(path,bad)
  await assert.rejects(account.load(),/invalid-data/)
 }
 const changed={...job,stage:'Interview'}
 server.set(path,{...saved,payload:JSON.stringify(changed)})
 await assert.rejects(account.save({...example,jobs:[]}),/conflict/)
 assert.deepEqual(await account.load(),{...example,jobs:[changed]})
})
