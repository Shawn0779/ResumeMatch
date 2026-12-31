const {deviceAccounts, firebaseAccounts, validFirebaseConfig, blankWorkspace, checkWorkspace, existingName, normalizeEmail, profileName} = BrowserApp
interface AccountState {
  local: ReturnType<typeof deviceAccounts>
  cloud: Awaited<ReturnType<typeof firebaseAccounts>> | null
  user: AccountUser | null
  booting: boolean
  problem: string
  busy: boolean
  attempt?: {canceled: boolean} | null
}
const accountState: AccountState = {local: deviceAccounts(), cloud: null, user: null, booting: false, problem: '', busy: false}
const accountMessages: Record<string, string> = {
  'invalid-name': 'Use up to 60 characters. Include a letter, number or symbol and leave out angle brackets and control characters.',
  'name-busy': 'Wait for the refresh to finish, then try again.',
  'wrong-login': 'The email or password didn’t match. Try again.',
  'duplicate': 'A device profile already uses this email. Sign in instead.',
  'weak': 'Use at least 12 characters for a new password.',
  'remember-unavailable': 'This browser can’t keep an unlock key. Uncheck Remember me to continue.',
  'no-storage': 'Use a browser that allows secure storage. Guest scans are still available.',
  'storage-write': 'The browser couldn’t save this update. Check available storage.',
  'verify-first': 'Confirm your email before signing in. To resend the link, enter your password again.',
  'stale-refresh': 'You made edits while the saved copy was loading. Your edits were kept.',
  'expired': 'Your session expired. Please sign in again.',
  'conflict': 'Another window saved changes. Export your edits or reload the saved copy.',
  'invalid-data': 'This workspace could not be read. The existing copy is unchanged.',
  'too-large': 'This version is too large to sync. Shorten the drafts and try again.',
  'too-many': 'Too many records changed together. Remove smaller groups at a time.',
  'auth/popup-blocked': 'Allow pop-ups for this site, then try Google again.',
  'auth/popup-closed-by-user': 'Google sign-in was canceled. You can try again.',
  'auth/cancelled-popup-request': 'Google sign-in was canceled. Try again.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/unauthorized-domain': 'Google sign-in is unavailable on this domain.',
  'auth/email-already-in-use': 'Try signing in or requesting a password reset.',
  'auth/weak-password': 'Choose a stronger password with at least 12 characters.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/account-exists-with-different-credential': 'Use the original sign-in method for this account.',
  'auth/operation-not-allowed': 'This sign-in method is currently unavailable.',
  'auth/network-request-failed': 'Check your internet connection and try again.',
  'permission-denied': 'Account storage is unavailable. Check your sign-in and try again.',
  'unavailable': 'Can’t reach the server. Check your connection and try again.'
}
function accountError(e: unknown): string {
  const err = e as {code?: string; message?: string} | null
  if (err?.code && ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-not-found', 'auth/wrong-password'].includes(err.code)) {
    return accountMessages['wrong-login']!
  }
  return (err?.code && accountMessages[err.code]) || (err?.message && accountMessages[err.message]) || 'This action couldn’t be completed. Check your connection and browser storage.'
}
const googleMark = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84a10.12 10.12 0 0 1-4.39 6.64v5.52h7.12c4.16-3.83 6.55-9.47 6.55-16.17Z"/><path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.57-5.33l-7.12-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.08H4.33v5.7A22 22 0 0 0 24 46Z"/><path fill="#FBBC05" d="M11.69 28.17a13.26 13.26 0 0 1 0-8.34v-5.7H4.33a22.02 22.02 0 0 0 0 19.74Z"/><path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31A21.1 21.1 0 0 0 24 2 22 22 0 0 0 4.33 14.13l7.36 5.7c1.73-5.21 6.58-9.08 12.31-9.08Z"/></svg>'
const localNameKey = () => 'rm3:' + s.owner + ':displayName'
function currentName(): string {
  if (accountState.user) return existingName(accountState.user.displayName)
  try { return existingName(localStorage.getItem(localNameKey())) } catch { return '' }
}
function monogram(name: string): string {
  const words = name.split(' ')
  const letters = words.length > 1 ? [words[0] ?? '', words.at(-1) ?? ''] : words
  return letters.map(word => Array.from(word.toUpperCase()).find(c => /[\p{L}\p{N}\p{So}]/u.test(c)) || '').join('') || '●'
}
function editProfileName(): void {
  const user = accountState.user
  const owner = s.owner
  const previous = currentName()
  const here = () => user === accountState.user && owner === s.owner
  const detail = user?.kind === 'cloud'
    ? 'This name syncs with your ResumeMatch account. Your Google profile and resumes stay unchanged.'
    : user
      ? 'Your name is encrypted with this device profile. Your resumes stay unchanged.'
      : 'This name stays in this browser. Anyone using this workspace can see it.'
  modal(previous ? 'Edit name' : 'Add name',
    '<form id="nameForm" class="authForm"><label for="displayName">Display name</label>' +
    '<input class="input" type="text" id="displayName" autocomplete="nickname" dir="auto" placeholder="Your name" aria-describedby="nameHint nameError" value="' + h(previous) + '">' +
    '<small id="nameHint">' + detail + (previous ? ' Clear the field to remove your name.' : '') + '</small>' +
    '<div class="authMessage bad" id="nameError" role="alert"></div>' +
    '<div class="tools end">' + btn('profile', 'Cancel') + '<button type="submit" class="primary" id="saveName" disabled>Save</button></div></form>')
  const form = $('#nameForm') as HTMLFormElement
  const input = $('#displayName') as HTMLInputElement
  const save = $('#saveName') as HTMLButtonElement
  const error = $('#nameError')!
  const active = () => here() && dialog.open && $('#nameForm') === form
  const update = () => {
    error.textContent = ''
    input.setAttribute('aria-invalid', 'false')
    try {
      const name = profileName(input.value)
      save.disabled = name === previous
      save.textContent = previous && !name ? 'Remove name' : 'Save'
    } catch {
      error.textContent = accountMessages['invalid-name']!
      input.setAttribute('aria-invalid', 'true')
      save.disabled = true
      save.textContent = 'Save'
    }
  }
  input.oninput = update
  form.onsubmit = async e => {
    e.preventDefault()
    if (!active() || input.readOnly || user?.savingName) return
    update()
    if (save.disabled) return
    const name = profileName(input.value)
    save.disabled = input.readOnly = true
    save.textContent = 'Saving…'
    const back = $('#nameForm [data-act="profile"]')
    if (back) back.textContent = 'Back'
    if (user) user.savingName = true
    try {
      if (user?.refreshing) throw Error('name-busy')
      if (user?.kind === 'cloud' && user.setDisplayName) await user.setDisplayName(name)
      else if (user) {
        user.pendingName = name
        await queueWorkspace()
        if (user.error) throw Error('name-save')
      } else {
        try { localStorage.setItem(localNameKey(), name) } catch { throw Error('storage-write') }
      }
      if (!here()) return
      paintAccount()
      if (active()) {
        about('profile');
        ($('#dialog [data-act="editName"]') as HTMLElement | null)?.focus({preventScroll: true})
      }
      notify(name ? 'Name saved.' : 'Name removed.')
    } catch (err) {
      if (!here()) return
      const message = (err as Error)?.message === 'name-save' ? (user?.error || '') : accountError(err)
      if (active()) {
        input.readOnly = false
        const cancel = $('#nameForm [data-act="profile"]')
        if (cancel) cancel.textContent = 'Cancel'
        update()
        error.textContent = message
        input.focus()
      } else notify(message)
    } finally {
      if (user) { user.savingName = false; delete user.pendingName }
    }
  }
  update()
  input.focus()
  input.select()
}
function paintAccount(): void {
  const signed = accountState.user || s.access.signed
  const trigger = $('#signIn') as HTMLButtonElement | null
  const badge = $('.profile') as HTMLElement | null
  if (trigger) {
    trigger.hidden = !!signed
    trigger.disabled = accountState.booting
    trigger.textContent = accountState.booting ? 'Loading…' : 'Sign in'
  }
  if (badge) {
    const email = accountState.user?.email || s.access.email || ''
    const name = currentName()
    badge.title = name || (signed ? (email || 'My account') : 'Workspace settings')
    badge.setAttribute('aria-label', signed ? 'Account and settings' : 'Workspace settings')
    badge.innerHTML = signed || name ? '<span class="monogram">' + h(monogram(name || email)) + '</span>' : icon('settings-2', 19)
  }
  showSaveState()
}
function showSaveState(): void {
  const node = $('#saveState')
  if (!node) return
  const a = accountState.user
  const problem = a?.error
  node.hidden = !a || (!problem && !a.dirty && !a.scheduled)
  node.textContent = problem ? 'Changes not saved · Review' : a?.dirty || a?.scheduled ? 'Saving…' : ''
  node.classList.toggle('issue', !!problem)
}
function accountLocation(): string {
  const u = accountState.user
  return u?.kind === 'cloud' ? 'in your account' : u?.kind === 'device' ? 'in your encrypted device profile' : 'in this browser'
}
function storedNotice(text: string): string {
  return accountState.user?.dirty ? 'Saving changes…' : text
}
function rememberedScan(): SavedVersion | undefined {
  return accountState.user && s.rememberId ? s.ver.find(item => item.id === s.rememberId && item.remember) : undefined
}
function snapshotScan(id: string): SavedVersion {
  const {r, j, file, details, drafts, sample} = s
  const label = [details.title, details.company].filter(Boolean).join(' · ') || file || 'Scan'
  return {id, r, j, file, details: {...details}, drafts: structuredClone(drafts), sample, remember: true, score: activeReport().score, name: label, date: new Date().toISOString()}
}
function toggleRemember(): void {
  if (!accountState.user || !s.report) return
  const current = rememberedScan()
  const versions = s.ver.map(row => row.remember ? {...row, remember: false} : row)
  if (current) {
    s.rememberId = ''
    checkpointDrafts()
    storeData('ver', versions)
    notify('Automatic saving stopped. The last copy is in Versions.')
  } else {
    const id = uid()
    s.rememberId = id
    s.pref = id
    storeData('ver', [snapshotScan(id), ...versions])
    notify('This scan will reopen when you sign in.')
  }
  go(s.page, false)
}
function saveDraftChanges(): void {
  const current = rememberedScan()
  if (!current || !s.report) return
  const account = accountState.user!
  s.ver = [{...snapshotScan(s.rememberId), name: current.name}, ...s.ver.filter(v => v.id !== s.rememberId)]
  clearTimeout(account.timer)
  account.scheduled = true
  account.timer = setTimeout(() => { if (account === accountState.user) queueWorkspace() }, 650)
  showSaveState()
}
function queueWorkspace(): Promise<void> | undefined {
  const account = accountState.user
  if (!account) return
  clearTimeout(account.timer)
  account.scheduled = false
  account.dirty = true
  account.error = null
  showSaveState()
  if (account.writing) { account.again = true; return account.writing }
  // Serialize writes. A rapid second edit is included in the next immutable snapshot.
  account.writing = (async () => {
    try {
      do {
        account.again = false
        const snapshot: SavedWorkspace = structuredClone({jobs: s.jobs, ver: s.ver})
        const name = account.pendingName ?? account.displayName
        if (account.kind === 'device' && name) snapshot.displayName = name
        await account.save(snapshot)
        if (account.kind === 'device') account.displayName = name
      } while (account.again && account === accountState.user)
      account.dirty = false
    } catch (e) {
      account.error = accountError(e)
      if (account === accountState.user) notify('Changes not saved. Open your account to review.')
    } finally {
      account.writing = null
      if (account === accountState.user) {
        showSaveState()
        if (!account.dirty && !account.scheduled && $('#toast')?.textContent === 'Saving changes…') notify('Changes saved.')
      }
    }
  })()
  return account.writing
}
function startWorkspace(user: SignedInSession, quiet = false): void {
  releaseWorker()
  if (accountState.user) { clearTimeout(accountState.user.timer); clearScan(); s.page = 'scan' }
  s.lab = undefined
  accountState.user = user
  s.owner = user.kind + ':' + user.id
  s.jobs = user.initial.jobs
  s.ver = user.initial.ver
  if (user.kind === 'device') accountState.user.displayName = existingName(user.initial.displayName)
  accountState.user.initial = null
  s.pref = null; s.filter = 'All'; s.search = ''; s.recent = ''
  const printEl = $('#print'); if (printEl) printEl.textContent = ''
  // Preserve a guide's builder or sample if a remembered account resolves later.
  if (quiet && guideStart) { paintAccount(); return }
  if (dialog.open) dialog.close()
  dialog.innerHTML = ''
  s.rememberId = ''
  const empty = s.page === 'scan' && !s.r && !s.j
  const last = s.ver.find(v => v.remember === true)
  if (empty && last) restore(last.id)
  else go(empty && s.ver.length ? 'history' : empty && s.jobs.length ? 'jobs' : s.page, false)
  if (!quiet) notify(accountState.user.warn || (user.kind === 'device' ? 'Device profile unlocked.' : 'Signed in. Your workspace is ready.'))
}
function leaveWorkspace(message: string): void {
  clearTimeout(accountState.user?.timer)
  accountState.user = null
  clearScan()
  Object.assign(s, {owner: 'offline', jobs: [], ver: [], filter: 'All', search: '', recent: '', tool: 'rewrite'})
  const printEl = $('#print'); if (printEl) printEl.textContent = ''
  if (dialog.open) dialog.close()
  dialog.innerHTML = ''
  readData(); go('scan')
  notify(message)
}
async function logoutAccount(discard = false): Promise<void> {
  const current = accountState.user
  if (!current) return
  if (current.scheduled) queueWorkspace()
  if (current.writing) await current.writing
  if (current !== accountState.user) return
  if (!discard && !current.dirty && unsavedEdits()) {
    confirmBox('Discard unsaved edits?', 'Cancel and save a version to keep your drafts before signing out.', () => { void logoutAccount(true) }, 'Discard and sign out')
    return
  }
  if (current.dirty && !discard) {
    confirmBox('Leave without saving?', 'Your latest changes have not been saved. Export your data from the account menu first to keep a copy.', () => { void logoutAccount(true) }, 'Discard and sign out')
    return
  }
  try {
    current.signingOut = true
    await current.logout()
    if (current === accountState.user) leaveWorkspace('Signed out. Guest workspace restored.')
    if (current.kind === 'device') try { localStorage.setItem('rm4:logout', current.id + '|' + Date.now()) } catch {}
  } catch { notify('Could not finish signing out. Try again before leaving this device.') }
  finally { current.signingOut = false }
}
async function refreshWorkspace(force = false): Promise<void> {
  const account = accountState.user
  if (!account) return
  if (account.scheduled) queueWorkspace()
  if (account.writing) await account.writing
  if (account !== accountState.user || account.refreshing || account.savingName) return
  if (account.dirty && !force) {
    confirmBox('Reload saved copy?', 'This will replace unsaved changes in this window. Export them first if you need a copy.', () => { void refreshWorkspace(true) }, 'Reload saved copy')
    return
  }
  const {jobs, ver} = s
  const unchanged = () => account === accountState.user && jobs === s.jobs && ver === s.ver
  const result = (message: string) => {
    const status = $('#dialog[open] .privacyList [data-act="reloadSaved"] small')
    if (status) {
      status.classList.add('refreshResult')
      status.textContent = message
    } else notify(message)
  }
  account.refreshing = true
  try {
    if (account.refreshName) await account.refreshName()
    if (!unchanged() || !account.load) return
    const data = await account.load(unchanged)
    if (!unchanged()) return
    s.ver = data.ver; s.jobs = data.jobs
    if (account.kind === 'device') account.displayName = existingName(data.displayName)
    // Keep an open, remembered draft aligned with the newly accepted copy.
    if (s.rememberId) {
      const saved = rememberedScan()
      if (saved) { s.details = {...saved.details}; s.drafts = structuredClone(saved.drafts); checkpointDrafts() }
      else s.rememberId = ''
    }
    account.dirty = false; account.error = null; showSaveState()
    // Refresh the counts without navigating away from the open Settings window.
    if (dialog.open && $('#dialog.settings')) {
      renderPage(s.page, false)
      if ($('#dialog .accountSummary')) about('profile')
    } else go(s.page, false)
    result('Latest saved data loaded.')
  } catch (e) { if (account === accountState.user) result(accountError(e)) }
  finally { account.refreshing = false }
}
function guestSaves(): SavedWorkspace {
  try {
    const guest = checkWorkspace({
      ver: JSON.parse(localStorage.getItem('rm3:offline:ver') || '[]'),
      jobs: JSON.parse(localStorage.getItem('rm3:offline:jobs') || '[]')
    })
    const versions = new Set(s.ver.map(row => row.id))
    const jobs = new Set(s.jobs.map(row => row.id))
    const links = new Set(s.jobs.flatMap(row => row.url ? [postingKey(row.url)] : []))
    return {
      ver: guest.ver.filter(row => !versions.has(row.id)),
      jobs: guest.jobs.filter(row => !jobs.has(row.id) && (!row.url || !links.has(postingKey(row.url))))
    }
  } catch { return blankWorkspace() }
}
function importGuest(): void {
  const current = accountState.user
  if (!current) return
  const guest = guestSaves()
  const count = guest.jobs.length + guest.ver.length
  if (!count) { notify('No new guest saves here.'); return }
  const destination = current.kind === 'cloud' ? 'your online account on Firebase' : 'your encrypted device profile'
  confirmBox('Copy guest saves?', h(guest.ver.length) + ' saved versions with drafts and ' + h(guest.jobs.length) + ' jobs with notes will be copied to ' + destination + '. Only copy your own records. Originals will stay in the guest workspace.', () => {
    if (accountState.user !== current) return
    s.ver = [...s.ver, ...guest.ver]; s.jobs = [...s.jobs, ...guest.jobs]
    queueWorkspace(); go(s.page, false); notify('Saving copied records…')
  }, 'Copy records', 'primary')
}
function profilePanel(): string {
  const u = accountState.user
  const platform = !standalone && s.access.signed
  const address = u?.email || s.access.email
  const description = u?.kind === 'cloud' ? 'Account sync · Google Firebase' : u ? 'Encrypted · This browser only' : platform ? 'Signed in · This browser only' : 'This browser only'
  const guest = u ? guestSaves() : blankWorkspace()
  const copies = guest.jobs.length + guest.ver.length
  // All rows share the same layout. Only destinations get a disclosure indicator.
  const row = (action: string, symbol: string, title: string, subtitle: string, opens = false) => {
    const hint = action === 'reloadSaved' ? '<small role="status">' : '<small>'
    const label = '<span>' + h(title) + hint + h(subtitle) + '</small></span>'
    if (action === 'signOut' && platform && !u) {
      return '<a class="btn" target="_top" href="/signout-with-chatgpt?return_to=/">' + icon(symbol) + label + '</a>'
    }
    return btn(action, label, symbol, opens ? 'btn disclosure' : 'btn')
  }
  const copyButton = copies ? row('importGuest', 'copy', 'Copy guest saves (' + copies + ')', 'Keep the originals in guest mode') : ''
  const name = currentName()
  const heading = h(name || address || (platform ? 'My account' : 'Guest workspace'))
  const avatar = name ? '<span class="iconbox monogram" aria-hidden="true">' + h(monogram(name)) + '</span>' : box(u ? 'shield-check' : 'user-round')
  const edit = btn('editName', name ? 'Edit' : 'Add name', 'pencil-line', 'link editName')
  const warning = u?.error ? `<div class="saveProblem" role="alert">${h(u.error)}<div class="tools">${btn('retrySave', 'Retry save', 'refresh-cw', 'soft') + btn('reloadSaved', 'Reload saved copy', null, 'link')}</div></div>` : ''
  const signedIn = u || platform
  const count = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')
  const detail = u?.error ? 'Review changes' : u?.dirty || u?.scheduled ? 'Saving changes…' : u?.kind === 'cloud' ? 'Synced' : u ? 'Encrypted' : platform ? 'Local saves' : 'Guest saves'
  return '<div class="accountSummary"><div class="identityLine">' + avatar + '<div class="identityText"><strong dir="auto">' + heading + '</strong>' +
    (name && address ? '<small dir="ltr">' + h(address) + '</small>' : '') + '<small>' + description + '</small></div>' + edit + '</div>' +
    '<div class="summaryFooter">' + btn('nav', count(s.ver.length, 'version'), null, 'link', 'history') +
    btn('allJobs', count(s.jobs.length, 'job'), null, 'link') + '<small>' + h(detail) + '</small></div></div>' +
    warning + '<div class="privacyList">' + (signedIn ? '' : btn('signIn', 'Sign in or create account', 'user-round', 'primary')) + copyButton +
    row('security', 'shield-check', 'Security & data', 'Access, privacy and backups', true) +
    (u && !u.error ? row('reloadSaved', 'refresh-cw', 'Refresh saved data', u.kind === 'cloud' ? 'Load the latest jobs and versions' : 'Reload from this device') : '') +
    row('appearance', document.documentElement.dataset.theme === 'dark' ? 'moon' : 'sun', 'Appearance', 'Light, Dark or System', true) +
    row('help', 'circle-question-mark', 'Help', 'Using ResumeMatch', true) +
    (signedIn ? row('signOut', 'user-round', 'Sign out', u ? 'Return to the guest workspace' : 'End this browser session') : '') + '</div>'
}
function securityPanel(): void {
  const u = accountState.user
  const cloud = u?.kind === 'cloud'
  const device = u?.kind === 'device'
  const platform = !standalone && s.access.signed
  const providers = cloud ? u.providers || [] : []
  const password = providers.includes('password')
  const google = providers.includes('google.com')
  const method = password ? google ? 'Password and Google' : 'Email and password' : google ? 'Google' : 'Verified email'
  const session = device ? (u.expires ? 'Anyone using this browser can open this profile until ' + new Date(u.expires).toLocaleDateString() + '.' : 'Automatic unlock is off. Device passwords can’t be reset.')
    : cloud ? method + '. Sign out on shared devices.'
    : platform ? 'Signed in through ChatGPT.' : 'Anyone using this browser can open your saved work.'
  const storage = device ? 'Your name, jobs and versions are encrypted here. Clearing site data removes them.'
    : cloud ? 'Your name, jobs, versions and drafts sync with Firebase. Guest data stays separate.'
    : 'Your name, jobs and versions stay in this browser without encryption or sync.'
  const access = device && u.expires ? '<button class="link" data-act="forgetDevice" aria-label="Turn off automatic unlock">Turn off</button>'
    : password ? btn('resetSigned', 'Reset password', null, 'link')
    : !u && !platform ? btn('signIn', 'Sign in', null, 'link') : ''
  const title = device ? (u.expires ? 'Automatic unlock' : 'Device profile') : cloud ? 'Online account' : platform ? 'ChatGPT account' : 'Guest access'
  const card = (i: string, heading: string, text: string, actions = '') =>
    '<section class="securityBlock"><h3>' + box(i) + heading + '</h3><p>' + h(text) + '</p>' + actions + '</section>'
  const backup = '<input type="file" id="backupFile" accept=".json,application/json" hidden>' +
    '<div class="backupActions">' + btn('backup', '<span>Export<span> saved data</span></span>', 'download') +
    btn('restoreBackup', '<span>Restore<span> backup</span></span>', 'upload') + '</div>'
  modal('Security &amp; data', '<div class="securityGrid">' +
    card('shield-check', title, session, access + '<p role="status" id="securityStatus"></p>') +
    card('hard-drive', 'Saved data', storage) +
    card('scan-line', 'Resume privacy', 'Scans and practice run here. Original files never sync.', btn('privacy', 'Details', null, 'link')) +
    card('download', 'Backups', 'The JSON file holds jobs, drafts and versions. Keep it private.', backup) +
    '</div><div class="tools end securityNav">' + btn('wipe', 'Clear workspace', 'trash-2', 'link red') + btn('close', 'Done', null, 'primary') + '</div>', false, 'security')
  const picker = $<HTMLInputElement>('#backupFile')!
  picker.onchange = async () => {
    const file = picker.files?.[0]
    picker.value = ''
    if (file && !picker.disabled) {
      picker.disabled = true
      try { await previewBackup(file, picker) } finally { picker.disabled = false }
    }
  }
}
async function forgetDevice(b: HTMLButtonElement): Promise<void> {
  const user = accountState.user
  if (user?.kind !== 'device' || !user.expires) return
  b.disabled = true
  try {
    await accountState.local.forget(user.id)
    if (user !== accountState.user) return
    user.expires = 0
    if (b.isConnected && dialog.open) {
      securityPanel()
      const status = $('#securityStatus'); if (status) status.textContent = 'This profile stays open until you close the tab or sign out.'
    }
  } catch {
    b.disabled = false
    if (b.isConnected && dialog.open) {
      const status = $('#securityStatus'); if (status) status.textContent = 'Could not change automatic unlock. Try again.'
    }
  }
}
function resetSigned(): void {
  const user = accountState.user
  if (user?.kind !== 'cloud' || !user.email || !user.providers?.includes('password')) return
  const email = user.email
  modal('Reset password', '<p>Send a password reset link to <strong>' + h(user.email) + '</strong>?</p><p role="status" id="resetStatus"></p><div class="tools end">' + btn('security', 'Back') + '<button class="primary" id="confirmReset">Send reset link</button></div>')
  const button = $('#confirmReset') as HTMLButtonElement
  const status = $('#resetStatus')!
  button.onclick = async () => {
    if (user !== accountState.user || button.disabled) return
    button.disabled = true; status.textContent = 'Sending…'
    try { await accountState.cloud!.reset(email); status.textContent = 'Check your inbox for the reset link.'; button.hidden = true }
    catch (e) { status.textContent = accountError(e); button.disabled = false }
  }
}
function showAccount(mode: 'login' | 'create' | 'reset' = 'login', prefill = '', deviceOnly = false, message = ''): void {
  if (!standalone) { window.open('/signin-with-chatgpt?return_to=/', '_top'); return }
  if (accountState.user) { about('profile'); return }
  if (accountState.booting || accountState.busy) { notify('Finishing account setup…'); return }
  const provider = (!deviceOnly && accountState.cloud) || accountState.local
  const local = provider.kind === 'device'
  const create = mode === 'create'
  const reset = mode === 'reset'
  const title = reset ? 'Reset your password' : create ? (local ? 'Create a device profile' : 'Create your account') : (local ? 'Sign in on this device' : 'Welcome back')
  const caption = reset ? 'Enter your email for a reset link. Use the latest one.'
    : local ? (create ? 'Your profile is encrypted here. If you lose your password or clear browser data, you can’t recover it.' : 'Encrypted in this browser. Device passwords can’t be reset.')
    : create ? 'We’ll email a verification link.'
    : 'Sync jobs and resumes. Guest data stays separate.'
  const actionLabel = reset ? 'Send reset link' : create ? (local ? 'Create device profile' : 'Create account') : 'Sign in'
  const switchMode = reset ? 'Back to sign in' : create ? 'Sign in' : local ? 'Create device profile' : 'Create account'
  const alternate = local ? accountState.cloud ? 'Use an online account' : '' : reset ? '' : 'Use a device profile'
  const googleInfo = local && !accountState.cloud ? (accountState.problem || 'Google sign-in and sync need the connected website.') : ''
  const markup = `<form id="accountForm" class="authForm" method="dialog" autocomplete="on">
 <p class="authCaption">${caption}</p>
 ${reset || local ? '' : `<button class="googleBtn" id="googleBtn" type="button">${googleMark}Sign in with Google</button>
 <div class="authDivider"><span>or use email</span></div>`}
 <div class="authFields">
 <label for="authEmail">Email address</label>
 <input id="authEmail" name="email" class="input" type="email" autocomplete="username" required maxlength="254" placeholder="you@example.com" autocapitalize="none" spellcheck="false" value="${h(prefill)}">
 ${reset ? '' : `<div class="authLine"><label for="authPass">Password</label>${!create && !local ? '<button type="button" class="link" id="forgot">Forgot password?</button>' : ''}</div>
 <div class="secretField"><input class="input" id="authPass" name="password" autocomplete="${create ? 'new-password' : 'current-password'}" type="password" required ${create ? 'minlength="12"' : ''} maxlength="256" placeholder="${create ? 'At least 12 characters' : 'Enter your password'}">
 <button type="button" id="showSecret" aria-label="Show password">${icon('eye', 19)}</button></div>
 <small class="passHelp" id="passwordHint" aria-live="polite"></small>
 <small id="capsNotice" role="status" hidden>Caps Lock is on</small>
 <label class="stayIn"><input id="rememberAccount" type="checkbox">${local ? 'Remember me here for 30 days' : 'Stay signed in on this device'}</label>
 <small id="rememberHint" hidden>Use only on a private device.</small>`}
 <div class="authMessage" role="status" id="authMessage">${h(message)}</div>
 <button type="button" class="link" id="resendMail" hidden>Resend verification email</button>
 <button class="primary authSubmit" id="submitAuth" type="submit">${actionLabel}</button>
 </div>
 <div class="authSwitch">${reset ? '' : create ? 'Already have one?' : 'New here?'} <button class="link" id="switchAuth" type="button">${switchMode}</button></div>
 ${googleInfo ? '<small id="googleHint">' + h(googleInfo) + '</small>' : ''}
 <div class="authBottom">${alternate ? '<button class="link" id="useOtherMode" type="button">' + alternate + '</button>' : ''}${btn('close', 'Continue as guest', null, 'link')}</div>
 </form>`
  modal(title, markup)
  const form = $('#accountForm') as HTMLFormElement
  const email = $('#authEmail') as HTMLInputElement
  const pass = $('#authPass') as HTMLInputElement | null
  const status = $('#authMessage')!
  const showStatus = (text: string, error = false) => { status.textContent = text; status.classList.toggle('bad', error) }
  const switchTo = (target: 'login' | 'create' | 'reset', device = local) => showAccount(target, email.value, device)
  ;($('#switchAuth') as HTMLButtonElement).onclick = () => switchTo(reset || create ? 'login' : 'create')
  if (alternate) ($('#useOtherMode') as HTMLButtonElement).onclick = () => showAccount('login', email.value, !local)
  if (!reset && pass) {
    const remember = $('#rememberAccount') as HTMLInputElement
    const hint = $('#passwordHint')!
    remember.onchange = () => { const rh = $('#rememberHint'); if (rh) rh.hidden = !remember.checked }
    remember.setAttribute('aria-describedby', 'rememberHint')
    pass.setAttribute('aria-describedby', 'passwordHint capsNotice')
    const advice = () => {
      const left = 12 - pass.value.length
      hint.textContent = !create ? '' : !pass.value ? 'Use 12 or more characters.' : left > 0 ? left + ' more character' + (left === 1 ? '' : 's') + ' needed.' : 'Minimum length met.'
      hint.classList.toggle('met', create && left <= 0)
    }
    pass.oninput = advice; advice()
    pass.onkeydown = pass.onkeyup = e => { const c = $('#capsNotice'); if (c) c.hidden = !e.getModifierState?.('CapsLock') }
    pass.onblur = () => { const c = $('#capsNotice'); if (c) c.hidden = true }
    ;($('#showSecret') as HTMLButtonElement).onclick = e => {
      const reveal = pass.type === 'password'
      pass.type = reveal ? 'text' : 'password'
      const b = e.currentTarget as HTMLButtonElement
      b.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password')
      b.innerHTML = icon(reveal ? 'eye-off' : 'eye', 19)
    }
    if (!local && !create) ($('#forgot') as HTMLButtonElement).onclick = () => switchTo('reset')
  }
  const run = async (method: 'email' | 'google' | 'resend') => {
    if (accountState.busy) return
    if (method !== 'google' && !form.reportValidity()) return
    const address = normalizeEmail(email.value)
    const remember = !reset && !!($('#rememberAccount') as HTMLInputElement | null)?.checked
    const password = pass?.value || ''
    if (method !== 'google' && create && password.length < 12) { showStatus(accountMessages.weak!, true); return }
    accountState.busy = true
    const attempt = {canceled: false}
    accountState.attempt = attempt
    const dismissed = () => attempt.canceled || !dialog.open || !form.isConnected
    if (pass?.type === 'text') ($('#showSecret') as HTMLButtonElement | null)?.click()
    const controls = Array.from(form.elements).filter((node): node is HTMLButtonElement | HTMLInputElement =>
      !(node as HTMLButtonElement).disabled && (node as HTMLElement).dataset?.act !== 'close'
    )
    for (const node of controls) node.disabled = true
    showStatus(method === 'google' ? 'Waiting for Google…' : reset ? 'Sending link…' : create ? 'Creating profile…' : 'Signing in…')
    try {
      if (method === 'resend' && provider.kind === 'cloud') {
        const sent = await provider.resend(address, password)
        showStatus(sent ? 'Check your inbox for the verification link.' : 'Your email is already verified. Sign in to continue.')
        return
      }
      if (reset && provider.kind === 'cloud') {
        await provider.reset(address)
        showStatus('If there’s an account for this address, check your email for a reset link.')
        return
      }
      const user = method === 'google' && provider.kind === 'cloud'
        ? await provider.google(remember)
        : await provider.authenticate({email: address, password, create, remember})
      if (dismissed()) { await user.logout(); return }
      if (user.kind === 'cloud') try { await accountState.local.forget() } catch {}
      if (dismissed()) { await user.logout(); return }
      startWorkspace(user)
    } catch (e) {
      if (dismissed()) return
      const msg = (e as Error)?.message
      if (msg === 'sent-verification' || msg === 'verification-unsent') {
        accountState.busy = false
        const text = msg === 'sent-verification'
          ? 'Check your inbox. Verify your email, then sign in here.'
          : 'Account created. We couldn’t send the verification email. Re-enter your password to resend the link.'
        showAccount('login', address, false, text)
        const resend = $('#resendMail'); if (resend) resend.hidden = false
        return
      }
      showStatus(accountError(e), true)
      if (msg === 'verify-first') { const resend = $('#resendMail'); if (resend) resend.hidden = false }
    } finally {
      if (accountState.attempt === attempt) accountState.attempt = null
      accountState.busy = false
      if (pass) {
        pass.value = ''
        pass.oninput?.(new Event('input'))
        if (pass.type === 'text' && form.isConnected) ($('#showSecret') as HTMLButtonElement | null)?.click()
      }
      for (const node of controls) node.disabled = false
    }
  }
  form.onsubmit = e => { e.preventDefault(); return run('email') }
  if (!local && !reset) ($('#googleBtn') as HTMLButtonElement).onclick = () => run('google')
  if (!local && !reset) ($('#resendMail') as HTMLButtonElement).onclick = () => run('resend')
}
async function configureAccounts(): Promise<void> {
  if (!standalone) return
  accountState.booting = true
  paintAccount()
  let cloud = false
  try {
    if (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname)) {
      const configURL = /\.(web\.app|firebaseapp\.com)$/.test(location.hostname) ? '/__/firebase/init.json' : './firebase.web.json'
      const res = await fetch(configURL, {credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6500)})
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const config = validFirebaseConfig(await res.json())
        if (config) {
          cloud = true
          accountState.cloud = await firebaseAccounts(config)
          accountState.cloud.watch(id => {
            const current = accountState.user
            if (current?.kind === 'cloud' && current.id !== id) {
              leaveWorkspace(current.signingOut && !id ? 'Signed out. Guest workspace restored.' : 'Account changed. Sign in again to open your workspace.')
            }
          })
        }
      }
    }
    const active = await accountState.cloud?.resume() ?? await accountState.local.resume()
    if (active) startWorkspace(active, true)
  } catch (e) {
    if (cloud) accountState.problem = 'Account sync is unavailable. Check your connection and reload.'
    if (cloud || (e as Error)?.message === 'verify-first') notify(accountState.problem || accountError(e))
  } finally {
    accountState.booting = false
    paintAccount()
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return
  if (dialog.open && ($('#authPass') as HTMLInputElement | null)?.type === 'text') ($('#showSecret') as HTMLButtonElement | null)?.click()
  if (accountState.user?.scheduled) queueWorkspace()
})
window.addEventListener('beforeunload', e => {
  if (accountState.user?.dirty || accountState.user?.scheduled || unsavedEdits()) { e.preventDefault(); e.returnValue = '' }
})
window.addEventListener('storage', e => {
  const user = accountState.user
  if (!user && e.key === localNameKey()) paintAccount()
  if (user?.kind === 'device' && e.key === 'rm4:logout' && e.newValue?.startsWith(user.id + '|')) leaveWorkspace('Signed out in another window.')
})
dialog.addEventListener('close', () => {
  if (!dialog.open) { activeGeneration?.(); activeGeneration = null; dialog.innerHTML = '' }
})
