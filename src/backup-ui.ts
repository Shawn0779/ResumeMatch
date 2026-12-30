const {Backups} = BrowserApp

function restoreCount(count: number, label: string): string {
  return count + ' ' + label + (count === 1 ? '' : 's')
}

function restoreBusy(user: AccountUser | null): boolean {
  return !!(accountState.booting || accountState.busy || user?.writing || user?.dirty
    || user?.scheduled || user?.refreshing || user?.savingName || user?.signingOut)
}

// Keep the existing saved workspace visible until the provider accepts the
// whole snapshot. Edits made while a write is pending are queued as usual.
async function saveRestoredRecords(user: AccountUser | null, additions: SavedWorkspace): Promise<boolean> {
  const before = {ver: s.ver, jobs: s.jobs}
  const merge = (): SavedWorkspace => ({
    ver: [...s.ver, ...additions.ver], jobs: [...s.jobs, ...additions.jobs]
  })
  const next = merge()
  if (!user) {
    Backups.saveGuestRestore(localStorage, s.owner, before, next)
    Object.assign(s, next)
    return true
  }
  if (user.kind === 'device' && user.displayName) next.displayName = user.displayName
  user.dirty = true
  user.again = false
  showSaveState()
  let saved = false
  let failure: unknown
  user.writing = Promise.resolve().then(() => user.save(next)).then(() => {
    if (user !== accountState.user) return
    Object.assign(s, merge())
    saved = true
  }).catch(error => { failure = error }).finally(() => {
    user.writing = null
    if (user !== accountState.user) return
    user.dirty = false
    if (user.again) queueWorkspace()
    else showSaveState()
  })
  await user.writing
  if (failure) throw failure
  return saved
}

async function previewBackup(file: File, picker: HTMLInputElement): Promise<void> {
  const user = accountState.user
  const owner = s.owner
  const here = () => dialog.open && user === accountState.user && owner === s.owner
  const status = $('#securityStatus')!
  if (restoreBusy(user)) { status.textContent = 'Finish saving your changes before restoring a backup.'; return }
  status.textContent = 'Checking backup…'
  let backup: SavedWorkspace
  try {
    backup = await Backups.readBackup(file)
  } catch (error) {
    if (here() && picker === $('#backupFile')) {
      status.textContent = error instanceof Error && error.message === 'backup-size'
        ? 'Choose a JSON backup up to ' + Backups.backupLimitMB + ' MB.'
        : 'This file could not be read. Choose a JSON backup exported by ResumeMatch.'
    }
    return
  }
  if (!here() || picker !== $('#backupFile')) return
  const base = {jobs: s.jobs, ver: s.ver}
  const plan = Backups.planRestore(base, backup)
  const count = plan.ver.length + plan.jobs.length
  const destination = user?.kind === 'cloud' ? 'your online account on Firebase'
    : user ? 'your encrypted device profile' : 'this browser'
  const add = restoreCount(plan.ver.length, 'version') + ' and ' + restoreCount(plan.jobs.length, 'job')
  const summary = count ? 'Add ' + add + ' to ' + destination + '?' : 'There are no new records to add.'
  const details = [
    plan.skipped ? restoreCount(plan.skipped, 'existing record') + ' will be skipped.' : '',
    plan.unlinked ? restoreCount(plan.unlinked, 'job') + ' will be added without a linked version.' : '',
    'Your current scan and saved records will stay as they are.'
  ].filter(Boolean).join(' ')
  modal('Review backup', '<div class="securityBlock"><b>' + h(file.name) + '</b><p>' + h(summary) + '</p></div>' +
    '<p>' + h(details) + '</p><p id="restoreStatus" role="alert" class="error"></p>' +
    '<div class="tools end">' + btn('security', count ? 'Cancel' : 'Back to data') +
    (count ? '<button type="button" id="applyRestore" class="primary">Restore ' + restoreCount(count, 'record') + '</button>' : '') + '</div>')
  if (!count) return
  const apply = $<HTMLButtonElement>('#applyRestore')!
  const message = $('#restoreStatus')!
  apply.onclick = async () => {
    if (apply.disabled || !here() || apply !== $('#applyRestore')) return
    if (restoreBusy(user) || base.ver !== s.ver || base.jobs !== s.jobs) {
      message.textContent = 'Your workspace changed. Choose the backup again to review the latest counts.'
      return
    }
    apply.disabled = true
    apply.textContent = 'Restoring…'
    const exits = document.querySelectorAll<HTMLButtonElement>('#dialog [data-act="security"]')
    for (const button of exits) button.disabled = true
    try {
      if (!await saveRestoredRecords(user, plan) || user !== accountState.user || owner !== s.owner) return
      if (here() && apply === $('#applyRestore')) dialog.close()
      if (!dialog.open && (s.page === 'jobs' || s.page === 'history')) go(s.page, false)
      notify('Restored ' + add + '.')
    } catch (error) {
      if (user !== accountState.user || owner !== s.owner) return
      const detail = 'Restore failed. ' + accountError(error)
      if (here() && apply === $('#applyRestore')) {
        message.textContent = detail
        apply.disabled = false
        apply.textContent = 'Try again'
        for (const button of exits) button.disabled = false
      } else notify(detail)
    }
  }
}
