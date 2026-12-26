import {
  accountBytes, blankWorkspace, checkWorkspace, isRecord, normalizeEmail,
  type AcceptRefresh, type Credentials, type Workspace
} from './workspace-data.mts'

type Bytes = Uint8Array<ArrayBuffer>
type Profile = {id: string; rev: number; salt: Bytes; iv: Bytes; ciphertext: ArrayBuffer}
type Remembered = {id: string; key: CryptoKey; expires: number}
type VaultEntry = Profile | Remembered
type Change = (current: VaultEntry | undefined) => VaultEntry | null | undefined
type Vault = {
  (id: string, change?: Change): Promise<VaultEntry | undefined>
  noRemember?: boolean
}
type Unlocked = Pick<Profile, 'id' | 'rev' | 'salt'> & {key: CryptoKey; email: string; data: Workspace}
type DeviceSession = {
  kind: 'device'
  id: string
  email: string
  initial: Workspace
  expires?: number
  warn?: string
  save(data: Workspace): Promise<void>
  load(accept?: AcceptRefresh): Promise<Workspace>
  logout(): Promise<void>
}

// Preserve the rm4 envelope and key derivation so existing profiles still open.
const accountRandom = (count: number) => crypto.getRandomValues(new Uint8Array(count))

export async function localAccountId(email: string) {
  const hash = await crypto.subtle.digest('SHA-256', accountBytes('ResumeMatch/profile/1/' + normalizeEmail(email)))
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}

async function profileKey(password: string, salt: Bytes) {
  const base = await crypto.subtle.importKey('raw', accountBytes(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    {name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt}, base,
    {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']
  )
}

function envelope(id: string, rev: number, iv: Bytes) {
  return {name: 'AES-GCM', iv, additionalData: accountBytes('rm4:' + id + ':' + rev)}
}

async function sealWorkspace(context: Unlocked, data: Workspace, rev: number): Promise<Profile> {
  const {id, key, email, salt} = context
  const iv = accountRandom(12)
  const bytes = accountBytes(JSON.stringify({email, data: checkWorkspace(data)}))
  const ciphertext = await crypto.subtle.encrypt(envelope(id, rev, iv), key, bytes)
  return {id, rev, salt, iv, ciphertext}
}

async function openWorkspace(record: Profile, key: CryptoKey): Promise<Unlocked> {
  const {id, rev, salt, iv, ciphertext} = record
  let decoded: ArrayBuffer
  try {
    decoded = await crypto.subtle.decrypt(envelope(id, rev, iv), key, ciphertext)
  } catch {
    throw Error('wrong-login')
  }
  const stored: unknown = JSON.parse(new TextDecoder().decode(decoded))
  if (!isRecord(stored) || typeof stored.email !== 'string' || await localAccountId(stored.email) !== id) {
    throw Error('invalid-data')
  }
  return {id, key, email: stored.email, salt, rev, data: checkWorkspace(stored.data)}
}

export async function profileDatabase(factory: IDBFactory): Promise<Vault> {
  if (!factory || !globalThis.crypto?.subtle) throw Error('no-storage')
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const op = factory.open('ResumeMatch.accounts.v1', 1)
    op.onupgradeneeded = () => op.result.createObjectStore('vault')
    op.onerror = op.onblocked = () => reject(Error('no-storage'))
    op.onsuccess = () => resolve(op.result)
  })
  db.onversionchange = () => db.close()
  // Revision comparison and update must share one IndexedDB transaction.
  return (id, change) => new Promise((resolve, reject) => {
    const tx = db.transaction('vault', change ? 'readwrite' : 'readonly')
    const table = tx.objectStore('vault')
    const read: IDBRequest<VaultEntry | undefined> = table.get(id)
    let result: VaultEntry | undefined
    let problem: unknown
    read.onsuccess = () => {
      try {
        result = read.result
        if (!change) return
        const next = change(result)
        if (next === null) table.delete(id)
        else if (next !== undefined) table.put(next, id)
      } catch (e) {
        problem = e
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(problem || Error('storage-write'))
  })
}

function encode(bytes: Bytes) {
  let raw = ''
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(raw)
}

function decode(value: unknown) {
  if (typeof value !== 'string') throw Error('invalid-data')
  return Uint8Array.from(atob(value), c => c.charCodeAt(0))
}

function readProfile(id: string, encoded: string): Profile {
  const stored: unknown = JSON.parse(encoded)
  if (!isRecord(stored) || stored.id !== id || typeof stored.rev !== 'number') throw Error('invalid-data')
  return {id, rev: stored.rev, iv: decode(stored.iv), salt: decode(stored.salt), ciphertext: decode(stored.ciphertext).buffer}
}

// Some file viewers disallow IndexedDB. Only the encrypted profile can be
// stored in local storage. Never serialize a remembered unlock key.
function localVault(storage: Storage): Vault {
  const fallback: Vault = async (id, change) => {
    if (id === 'remembered') {
      if (change?.(undefined)) throw Error('remember-unavailable')
      return
    }
    const apply = () => {
      const slot = 'rm4:vault:' + id
      const encoded = storage.getItem(slot)
      const current = encoded ? readProfile(id, encoded) : undefined
      const row = change?.(current)
      if (row) {
        if (!('ciphertext' in row)) throw Error('remember-unavailable')
        const result = {
          id, rev: row.rev, iv: encode(row.iv), salt: encode(row.salt),
          ciphertext: encode(new Uint8Array(row.ciphertext))
        }
        try { storage.setItem(slot, JSON.stringify(result)) } catch { throw Error('storage-write') }
      }
      return current
    }
    return globalThis.navigator?.locks ? globalThis.navigator.locks.request('rm4:' + id, apply) : apply()
  }
  fallback.noRemember = true
  return fallback
}

export async function availableVault(): Promise<Vault> {
  try {
    return await profileDatabase(globalThis.indexedDB)
  } catch {
    try {
      const storage = globalThis.localStorage
      storage.getItem('rm4:check')
      return localVault(storage)
    } catch {
      throw Error('no-storage')
    }
  }
}

export function deviceAccounts(openDB = availableVault) {
  let database: Promise<Vault> | undefined
  const vault = () => database ??= openDB()
  async function getProfile(id: string) {
    const run = await vault()
    const item = await run(id)
    if (item && !('ciphertext' in item)) throw Error('invalid-data')
    return item
  }
  async function forget(id?: string) {
    const run = await vault()
    await run('remembered', prev => !id || prev?.id === id ? null : undefined)
  }

  function session(context: Unlocked): DeviceSession {
    return {
      kind: 'device', id: context.id, email: context.email, initial: context.data,
      async save(next) {
        const rev = context.rev
        const row = await sealWorkspace(context, next, rev + 1)
        const run = await vault()
        await run(row.id, current => {
          if (!current || !('rev' in current) || current.rev !== rev) throw Error('conflict')
          return row
        })
        context.rev = row.rev
      },
      async load(accept) {
        const record = await getProfile(context.id)
        if (!record) throw Error('expired')
        const fresh = await openWorkspace(record, context.key)
        if (accept && !accept()) throw Error('stale-refresh')
        context.rev = fresh.rev
        return fresh.data
      },
      logout: () => forget(context.id)
    }
  }

  return {
    kind: 'device' as const,
    forget,
    async authenticate({email, password, create = false, remember = false}: Credentials) {
      if (!globalThis.crypto?.subtle) throw Error('no-storage')
      email = normalizeEmail(email)
      const id = await localAccountId(email)
      const run = await vault()
      const prior = await getProfile(id)
      if (remember && run.noRemember) throw Error('remember-unavailable')
      if (create && prior) throw Error('duplicate')
      if (create && password.length < 12) throw Error('weak')
      const salt = prior?.salt || accountRandom(16)
      const key = await profileKey(password, salt)
      let context: Unlocked
      if (create) {
        context = {id, email, salt, key, rev: 1, data: blankWorkspace()}
        const row = await sealWorkspace(context, context.data, context.rev)
        await run(id, other => {
          if (other) throw Error('duplicate')
          return row
        })
      } else {
        if (!prior) throw Error('wrong-login')
        context = await openWorkspace(prior, key)
      }
      await forget()
      const active = session(context)
      if (remember) {
        try {
          const expires = Date.now() + 30 * 86400000
          await run('remembered', () => ({id, key, expires}))
          active.expires = expires
        } catch {
          active.warn = 'This browser can’t remember your sign-in. Your saved data is still encrypted.'
        }
      }
      return active
    },
    async resume() {
      const run = await vault()
      const item = await run('remembered')
      if (!item) return null
      if (!('key' in item)) throw Error('invalid-data')
      if (item.expires <= Date.now()) { await forget(item.id); return null }
      const row = await getProfile(item.id)
      if (!row) { await forget(item.id); return null }
      return {...session(await openWorkspace(row, item.key)), expires: item.expires}
    }
  }
}
