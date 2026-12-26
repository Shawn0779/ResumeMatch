import {
  accountBytes, checkWorkspace, existingName, isRecord, profileName,
  type AcceptRefresh, type Credentials, type Workspace
} from './workspace-data.mts'

type FirebaseConfig = {projectId: string; appId: string; apiKey: string; authDomain: string}
type User = {
  uid: string
  emailVerified: boolean
  email: string | null
  displayName: string | null
  providerData: {providerId: string}[]
}
type Auth = {currentUser: User | null; authStateReady(): Promise<void>; signOut(): Promise<void>}
type GoogleProvider = {setCustomParameters(parameters: {prompt: string}): void}
type SignIn = (auth: Auth, email: string, password: string) => Promise<{user: User}>
type AuthSDK = {
  getAuth(app: object): Auth
  reload(user: User): Promise<void>
  updateProfile(user: User, changes: {displayName: string | null}): Promise<void>
  setPersistence(auth: Auth, persistence: object): Promise<void>
  browserLocalPersistence: object
  browserSessionPersistence: object
  createUserWithEmailAndPassword: SignIn
  signInWithEmailAndPassword: SignIn
  sendEmailVerification(user: User): Promise<void>
  sendPasswordResetEmail(auth: Auth, email: string): Promise<void>
  GoogleAuthProvider: new () => GoogleProvider
  signInWithPopup(auth: Auth, provider: GoogleProvider): Promise<{user: User}>
  onAuthStateChanged(auth: Auth, callback: (user: User | null) => void): () => void
}

type CloudRecord = {kind: 'jobs' | 'ver'; payload: string; rank: number}
type Transaction = {
  get(ref: object): Promise<{data(): unknown}>
  set(ref: object, value: CloudRecord): void
  delete(ref: object): void
}
type FirestoreSDK = {
  getFirestore(app: object): object
  collection(db: object, ...path: string[]): object
  doc(collection: object, id: string): object
  getDocsFromServer(collection: object): Promise<{docs: {id: string; data(): unknown}[]}>
  runTransaction(db: object, write: (tx: Transaction) => Promise<void>): Promise<void>
}
type Modules = [{initializeApp(config: FirebaseConfig): object}, AuthSDK, FirestoreSDK]

// Only a configured online workspace loads these SDKs. The offline build can
// start with no network connection or Firebase installation.
async function loadModules(): Promise<Modules> {
  const base = 'https://www.gstatic.com/firebasejs/13.4.0/'
  return Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js')
  ])
}

export function validFirebaseConfig(value: unknown): FirebaseConfig | null {
  if (!isRecord(value)) return null
  const {projectId, appId, apiKey, authDomain} = value
  if (typeof projectId !== 'string' || !/^[a-z][a-z0-9-]{4,29}$/.test(projectId)
    || typeof authDomain !== 'string' || authDomain !== projectId + '.firebaseapp.com'
    || typeof appId !== 'string' || !appId.trim() || typeof apiKey !== 'string' || !apiKey.trim()) return null
  return {projectId, appId, apiKey, authDomain}
}

function cloudRecord(value: unknown): CloudRecord {
  if (!isRecord(value) || (value.kind !== 'jobs' && value.kind !== 'ver')
    || typeof value.payload !== 'string' || typeof value.rank !== 'number' || !Number.isInteger(value.rank) || value.rank < 0) {
    throw Error('invalid-data')
  }
  return {kind: value.kind, payload: value.payload, rank: value.rank}
}

// A pending request can finish after another tab has switched accounts.
function signOutCurrent(auth: Auth, user: User) {
  if (auth.currentUser?.uid === user.uid) return auth.signOut()
}

export function firebaseWorkspace(auth: Auth, user: User, db: object, fs: FirestoreSDK, fa: AuthSDK) {
  const uid = user.uid
  function owner() {
    const current = auth.currentUser
    if (!current || current.uid !== uid || !current.emailVerified) throw Error('expired')
    return current
  }
  const records = fs.collection(db, 'resumeMatchUsers', uid, 'records')
  let known = new Map<string, CloudRecord>()

  async function load(accept?: AcceptRefresh) {
    owner()
    const snap = await fs.getDocsFromServer(records)
    owner()
    // An abandoned refresh must not replace the base for conflict detection.
    if (accept && !accept()) throw Error('stale-refresh')
    const rows: {jobs: unknown[]; ver: unknown[]} = {ver: [], jobs: []}
    const snapshot = new Map<string, CloudRecord>()
    const entries = snap.docs.map(doc => ({id: doc.id, record: cloudRecord(doc.data())}))
      .sort((a, b) => b.record.rank - a.record.rank)
    for (const {id, record} of entries) {
      const {kind, payload} = record
      let row: unknown
      try { row = JSON.parse(payload) } catch { throw Error('invalid-data') }
      if (!isRecord(row) || typeof row.id !== 'string' || id !== kind + '-' + row.id) throw Error('invalid-data')
      rows[kind].push(row)
      snapshot.set(id, record)
    }
    const workspace = checkWorkspace(rows)
    known = snapshot
    return workspace
  }

  async function save(rows: Workspace) {
    owner()
    checkWorkspace(rows)
    const next = new Map<string, CloudRecord>()
    const ops: string[] = []
    for (const kind of ['jobs', 'ver'] as const) {
      for (const [index, row] of rows[kind].entries()) {
        const id = kind + '-' + row.id
        const payload = JSON.stringify(row)
        const old = known.get(id)
        if (accountBytes(payload).byteLength > 900000) throw Error('too-large')
        const rank = old && index > 0 ? old.rank : Date.now()
        const record = old?.payload === payload ? old : {kind, payload, rank}
        next.set(id, record)
        if (old !== record) ops.push(id)
      }
    }
    for (const id of known.keys()) if (!next.has(id)) ops.push(id)
    // Read every changed record before writing, in the same transaction.
    if (ops.length > 450) throw Error('too-many')
    if (ops.length) await fs.runTransaction(db, async tx => {
      owner()
      const changes = await Promise.all(ops.map(async id => {
        const ref = fs.doc(records, id)
        const data = (await tx.get(ref)).data()
        return {id, ref, remote: data === undefined ? undefined : cloudRecord(data)}
      }))
      owner()
      for (const {id, ref, remote} of changes) {
        if (remote?.payload !== known.get(id)?.payload) throw Error('conflict')
        const record = next.get(id)
        if (record) tx.set(ref, record)
        else tx.delete(ref)
      }
    })
    known = next
  }

  return {
    kind: 'cloud' as const, id: uid, email: user.email, displayName: existingName(user.displayName),
    providers: (user.providerData || []).map(p => p.providerId),
    load, save, logout: () => signOutCurrent(auth, user),
    async refreshName() {
      await fa.reload(owner())
      this.displayName = existingName(owner().displayName)
    },
    async setDisplayName(value: string) {
      const current = owner()
      const name = profileName(value)
      await fa.updateProfile(current, {displayName: name || null})
      owner()
      this.displayName = name
    }
  }
}

export async function firebaseAccounts(config: FirebaseConfig, modules?: Modules) {
  const [appSDK, fa, fs] = modules ?? await loadModules()
  const app = appSDK.initializeApp(config)
  const auth = fa.getAuth(app)
  const db = fs.getFirestore(app)

  async function verified(user: User) {
    if (!user.emailVerified) {
      await signOutCurrent(auth, user)
      throw Error('verify-first')
    }
    const account = firebaseWorkspace(auth, user, db, fs, fa)
    try {
      const initial = await account.load()
      return {...account, initial}
    } catch (e) {
      await signOutCurrent(auth, user)
      throw e
    }
  }

  function persistence(remember = false) {
    return fa.setPersistence(auth, remember ? fa.browserLocalPersistence : fa.browserSessionPersistence)
  }

  return {
    kind: 'cloud' as const,
    async resume() {
      await auth.authStateReady()
      if (!auth.currentUser) await persistence(false)
      return auth.currentUser ? verified(auth.currentUser) : null
    },
    async authenticate({email, password, create, remember}: Credentials) {
      await persistence(remember)
      if (create) {
        const {user} = await fa.createUserWithEmailAndPassword(auth, email, password)
        try { await fa.sendEmailVerification(user) }
        catch (e) { throw Error('verification-unsent', {cause: e}) }
        finally { await signOutCurrent(auth, user) }
        throw Error('sent-verification')
      }
      const {user} = await fa.signInWithEmailAndPassword(auth, email, password)
      return verified(user)
    },
    async resend(email: string, password: string) {
      const {user} = await fa.signInWithEmailAndPassword(auth, email, password)
      try {
        if (user.emailVerified) return false
        await fa.sendEmailVerification(user)
        return true
      } finally {
        await signOutCurrent(auth, user)
      }
    },
    async reset(email: string) {
      try { await fa.sendPasswordResetEmail(auth, email) }
      catch (e) { if (!isRecord(e) || e.code !== 'auth/user-not-found') throw e }
    },
    async google(remember: boolean) {
      const provider = new fa.GoogleAuthProvider()
      provider.setCustomParameters({prompt: 'select_account'})
      // Start in the click task so the browser can open the Google popup.
      const {user} = await fa.signInWithPopup(auth, provider)
      try { await persistence(remember) }
      catch (e) { await signOutCurrent(auth, user); throw e }
      return verified(user)
    },
    watch: (fn: (uid: string) => void) => fa.onAuthStateChanged(auth, user => fn(user?.uid || ''))
  }
}
