// Opt-in integration test. Always use loopback and an isolated demo project.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {initializeApp, deleteApp} from 'firebase/app'
import * as authSDK from 'firebase/auth'
import * as firestore from 'firebase/firestore'
import {firebaseAccounts} from '../src/firebase-accounts.mts'

const projectId = 'demo-resumematch'
function loopback(name) {
  const host = process.env[name] || ''
  assert.match(host, /^127\.0\.0\.1:\d+$/, 'Start both local Firebase emulators before testing sync.')
  return new URL('http://' + host)
}
const authURL = loopback('FIREBASE_AUTH_EMULATOR_HOST')
const dbURL = loopback('FIRESTORE_EMULATOR_HOST')

async function client(t) {
  const config = {projectId, apiKey: 'demo-key', appId: 'demo-test'}
  const app = initializeApp(config, randomUUID())
  const auth = authSDK.getAuth(app)
  authSDK.connectAuthEmulator(auth, authURL.origin, {disableWarnings: true})
  const db = firestore.getFirestore(app)
  firestore.connectFirestoreEmulator(db, dbURL.hostname, Number(dbURL.port))
  t.after(() => deleteApp(app))
  // Node has no localStorage. All other auth and storage calls use the real SDK.
  const sdk = {...authSDK, browserLocalPersistence: authSDK.inMemoryPersistence,
    browserSessionPersistence: authSDK.inMemoryPersistence}
  const accounts = await firebaseAccounts(config, [{initializeApp: () => app}, sdk, firestore])
  return {accounts, db, auth}
}

async function createAccount(device) {
  const credentials = {email: randomUUID() + '@example.org', password: randomUUID()}
  const {accounts, auth, db} = device
  await assert.rejects(accounts.authenticate({...credentials, create: true}), /sent-verification/)
  await assert.rejects(accounts.authenticate(credentials), /verify-first/)
  const {user} = await authSDK.signInWithEmailAndPassword(auth, credentials.email, credentials.password)
  const records = firestore.collection(db, 'resumeMatchUsers', user.uid, 'records')
  await assert.rejects(firestore.getDocsFromServer(records), {code: 'permission-denied'})
  await auth.signOut()
  const url = new URL('/emulator/v1/projects/' + projectId + '/oobCodes', authURL)
  const response = await fetch(url, {redirect: 'error'})
  assert.ok(response.ok)
  const {oobCodes} = await response.json()
  const action = oobCodes.find(code => code.email === credentials.email && code.requestType === 'VERIFY_EMAIL')
  assert.ok(action, 'Expected a local verification link')
  await authSDK.applyActionCode(auth, action.oobCode)
  return credentials
}

test('verified accounts sync across sessions and protect other users and newer edits', {timeout: 45000}, async t => {
  const first = await client(t)
  const second = await client(t)
  const credentials = await createAccount(first)
  const owner = await first.accounts.authenticate(credentials)
  const job = {id:'job_1', date:'2026-01-01', title:'Analyst', company:'Example', stage:'Applied'}
  const version = {id:'v_1', date:job.date, name:'Example', r:'Built reports in Excel.', j:'Analyst',
    details:{company:job.company}, drafts:{letter:{text:'My letter',source:'Edited draft'}}, remember:true}
  const saved = {jobs:[job], ver:[version]}
  await owner.save(saved)
  const other = await second.accounts.authenticate(credentials)
  assert.deepEqual(other.initial, saved)
  const changed = {...saved, jobs:[{...job,notes:'Follow up'}]}
  await owner.save(changed)
  await assert.rejects(other.save({...saved, jobs:[]}), /conflict/)
  assert.deepEqual(await other.load(), changed)
  await other.save({...changed, ver:[]})
  assert.deepEqual(await owner.load(), {...changed, ver:[]})
  await other.logout()
  const separate = await second.accounts.authenticate(await createAccount(second))
  assert.deepEqual(separate.initial, {jobs:[], ver:[]})
  const foreign = firestore.collection(second.db, 'resumeMatchUsers', owner.id, 'records')
  await assert.rejects(firestore.getDocsFromServer(foreign), {code:'permission-denied'})
  await assert.rejects(firestore.deleteDoc(firestore.doc(foreign,'jobs-job_1')), {code:'permission-denied'})
  assert.deepEqual((await owner.load()).jobs, changed.jobs)
  await owner.logout()
  await separate.logout()
})
