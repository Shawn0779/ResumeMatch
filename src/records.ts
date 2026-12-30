const uid = () => globalThis.crypto.randomUUID()
const today = () => {
  const d = new Date()
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().split('T')[0] ?? ''
}
const fmt = (d: string) =>
  new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})

function saveVersion(id?: string): void {
  const version = s.ver.find(row => row.id === id)
  if (id && !version) return
  const title = [s.details.title, s.details.company].filter(Boolean).join(' · ') || s.file || 'Resume'
  const suffix = ' · v' + (s.ver.length + 1)
  modal(version ? 'Rename version' : 'Save a version', slot => pageView.saveVersion(slot, {
    name: version?.name ?? title.slice(0, 160 - suffix.length) + suffix,
    rename: !!version,
    location: accountLocation(),
    onSave: version ? name => {
      const error = changeVersion(version, name)
      if (error) return error
      dialog.close()
      bindRecords()
      notify(storedNotice('Version renamed.'))
    } : storeVersion
  }));
  ($('#versionName') as HTMLInputElement | null)?.select()
}

function storeVersion(name: string): void {
  const {r, j, file, details, drafts, sample} = s
  const record: SavedVersion = {
    id: uid(), name, date: new Date().toISOString(), score: activeReport().score,
    r, j, file, details: {...details}, drafts: structuredClone(drafts), sample
  }
  if (!storeData('ver', [record, ...s.ver])) return
  s.pref = record.id
  checkpointDrafts()
  dialog.close()
  if (s.page === 'studio' && s.tool !== 'match') {
    if (s.tool === 'rewrite') renderReview()
    else renderWriting()
  }
  if (s.page === 'history') go('history', false)
  notify(storedNotice('Saved to Versions.'))
}

function viewVersion(id: string): void {
  const version = s.ver.find(e => e.id === id)
  if (!version) return
  modal(h(version.name), slot => pageView.version(slot, {version, date: fmt(version.date), onDownload: downloadDoc, onPair: downloadApplication}), true)
}

function restore(id: string): void {
  const v = s.ver.find(e => e.id === id)
  if (!v) return
  const revised = v.drafts.rewrite && v.drafts.rewrite.text !== v.r
  const act = () => analyze(
    {r: v.r, j: v.j, file: v.file ?? '', details: {...v.details}, drafts: structuredClone(v.drafts), sample: v.sample ?? false, pref: v.id, rememberId: v.remember ? v.id : '', mode: 'text'},
    () => notify('Version restored and rescanned.'),
    revised ? 'rewrite' : undefined
  )
  if (s.r || s.j) confirmBox('Restore this version?', 'Current unsaved inputs and drafts will be replaced. Your saved versions are unchanged.', act, 'Restore')
  else act()
}

const saveLink = (fromReport: boolean) =>
  (text: string, label: string, onError: (message: string) => void) => savePosting(text, label, fromReport, false, onError)

function bindRecords(): void {
  const shared = {versions: s.ver, formatDate: fmt}
  if (s.page === 'dashboard') {
    pageView.dashboard({...shared, name: currentName(), today: today(), jobs: s.jobs,
      current: s.report ? {title: studioContext(), sample: s.sample, score: currentReview()?.score ?? null, match: !!s.j.trim()} : null})
    return
  }
  if (s.page === 'history') {
    pageView.versions({...shared, jobs: s.jobs, location: accountLocation(), hasScan: !!s.report})
    return
  }
  pageView.jobs({
    ...shared, jobs: s.jobs, stages, board: !!s.board, onMove: changeStage, filter: s.filter, recent: s.recent ?? '', search: s.search,
    onExport: (rows, versions) => {
      try {
        Documents.downloadJobs(rows, versions, today())
        notify(rows.length + (rows.length === 1 ? ' job' : ' jobs') + ' exported without notes or resume text.')
      } catch { notify('Could not download the spreadsheet. Try a smaller selection.') }
    },
    onSearch: value => { s.search = value }, onSave: saveLink(false)
  })
}

function changeFollowUp(job: SavedJob, next: string): SavedJob[] | undefined {
  // A stale sheet or undo must never overwrite a newer record.
  if (!s.jobs.includes(job) || job.stage === 'Closed') return
  const jobs = s.jobs.map(row => row === job ? {...row, next} : row)
  if (!storeData('jobs', jobs)) return
  bindRecords()
  return jobs
}

function changeStage(id: string, stage: string): void {
  const row = s.jobs.find(j => j.id === id)
  if (!row || !stages.includes(stage) || row.stage === stage) return
  const changes = s.jobs.map(j => j === row ? moveJob(j, stage) : j)
  const saved = storeData('jobs', changes)
  const hadFocus = document.activeElement?.matches?.('select.stage')
  // Keep the query, selected view, open inputs and scroll position during a move.
  bindRecords()
  const control = Array.from(main.querySelectorAll<HTMLSelectElement>('select.stage')).find(x => x.dataset.id === id)
  if (control && !saved) control.value = row.stage
  if (hadFocus) (control ?? $<HTMLInputElement>('#find'))?.focus({preventScroll: true})
  if (saved) notify(storedNotice(row.title + ' moved to ' + stage + '.'))
}

function showLinkError(message: string): void {
  const text = $('#linkError')
  if (text) { text.className = 'error on'; text.textContent = message }
  $('#url')?.setAttribute('aria-invalid', 'true')
}

function savePosting(
  text: string,
  label = '',
  fromReport = false,
  allowNoLink = false,
  onError: (message: string) => void = notify
): boolean {
  const url = linkFromText(text)
  const info = url ? postingInfo(url, label) : null
  if (!info && !(allowNoLink && fromReport && s.report)) {
    onError('Enter one job posting link, such as https://jobs.example.com/designer.')
    return false
  }
  const key = url && postingKey(url)
  const existing = key ? s.jobs.find(j => j.url && postingKey(j.url) === key) : undefined
  const details = fromReport ? s.details : {}
  const meta = fromReport && s.report ? {score: activeReport().score, ver: s.pref || ''} : {}
  let row: SavedJob
  if (existing) {
    row = {...existing}
    if (row.placeholder && (details.title || (info && !info.placeholder))) {
      row.title = details.title || info!.title
      row.placeholder = false
    }
    row.company = row.company || details.company || info?.company || ''
    if (fromReport) { row.score = meta.score; if (meta.ver) row.ver = meta.ver }
  } else {
    row = {
      id: uid(), url: url || '', source: info?.source || '', title: details.title || info?.title || 'Job posting',
      company: details.company || info?.company || '', placeholder: !details.title && !!info?.placeholder,
      stage: 'Saved', date: today(), notes: '', next: '', ver: '', ...meta
    }
  }
  const next = [row, ...s.jobs.filter(item => item.id !== row.id)]
  if (!storeData('jobs', next)) {
    onError('This browser can’t save the job. Free up local storage or allow site data and try again.')
    return false
  }
  s.recent = row.id
  s.filter = 'All'
  s.search = ''
  go('jobs', fromReport)
  notify(storedNotice(existing ? (fromReport ? 'Match linked to the saved job.' : 'Already saved. Moved to the top.') : 'Job saved.'))
  return true
}

// A link can land directly on the tracker tab, including from another screen.
document.addEventListener('dragover', e => {
  const target = (e.target as Element | null)?.closest?.('#nav [data-value="jobs"]')
  if (!target || dialog.open || e.dataTransfer?.files?.length) return
  e.preventDefault()
  target.classList.add('linkOver')
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
})
document.addEventListener('dragleave', e => {
  const target = (e.target as Element | null)?.closest?.('#nav [data-value="jobs"]')
  if (target && !target.contains(e.relatedTarget as Node | null)) target.classList.remove('linkOver')
})
document.addEventListener('drop', e => {
  const target = (e.target as Element | null)?.closest?.('#nav [data-value="jobs"]')
  if (!target || dialog.open) return
  e.preventDefault()
  target.classList.remove('linkOver')
  const {url, label} = transferLink(e.dataTransfer!)
  if (url) savePosting(url, label)
  else notify('Drop a job posting link on Job tracker.')
})
document.addEventListener('paste', e => {
  if (e.defaultPrevented || s.page !== 'jobs' || dialog.open || !e.clipboardData ||
      (e.target as Element | null)?.closest?.('input,textarea,select,[contenteditable]')) return
  const {url, label} = transferLink(e.clipboardData)
  if (url) { e.preventDefault(); savePosting(url, label) }
})

const stageOptions = (status: string) =>
  stages.map(k => '<option ' + (k === status ? 'selected' : '') + '>' + k + '</option>').join('')

function entry(id: string, fromReport = false): void {
  if (fromReport) {
    const link = linkFromText(s.j)
    if (link && /\/(?:job[s]?|careers?|view|positions?|details|roles?|openings?|vacancy)(?:[/?#-]|$)|greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|indeed\./i.test(link)) {
      savePosting(link, '', true)
      return
    }
    modal('Track this job', slot => pageView.track(slot, {
      title: s.details.title ?? '', company: s.details.company ?? '', score: activeReport().score, onSave: saveLink(true)
    }));
    ($('#posting') as HTMLElement | null)?.focus({preventScroll: true})
    return
  }
  const item = id ? s.jobs.find(j => j.id === id) : {
    id: uid(), date: today(), title: '', company: '', stage: 'Saved', notes: '', next: ''
  } as SavedJob
  if (!item) return
  modal(id ? 'Edit job' : 'Add a job', `<form id="entry" novalidate>
 <div class="gr2">${inputField('Job title', 'jt', item.placeholder ? '' : item.title, item.title || 'Job title', 'text', false, 150) + inputField('Company', 'co', item.company, 'Company name', 'text', false, 150)}
 <label>Stage<select class="input" id="stage">${stageOptions(item.stage)}</select></label>${inputField('Date added', 'when', item.date || today(), '', 'date')}
 </div><div class="gr2"><label>Resume version<select class="input" id="currentV"><option value="">None linked</option>${s.ver.map(v => '<option value="' + h(v.id) + '" ' + (item.ver === v.id ? 'selected' : '') + '>' + h(v.name) + '</option>').join('')}</select></label>${inputField('Follow-up date', 'next', item.next, '', 'date')}</div>
 ${inputField('Job posting link', 'url', item.url ?? '', 'https://…', 'url', false, 8192)}
 <p id="linkError" role="alert" class="error"></p>
 <label>Notes<textarea id="notes" class="input" placeholder="Contacts, interview details or next steps" rows="3" maxlength="4000">${h(item.notes)}</textarea></label>
 <div class="tools end">${id ? btn('delJ', 'Delete', 'trash-2', 'link red', id) : ''}${btn('close', 'Cancel')}<button class="primary" type="submit">${id ? 'Save changes' : 'Add job'}</button></div></form>`, true)
  const form = $('#entry') as HTMLFormElement
  form.onsubmit = e => {
    e.preventDefault()
    const val = (fieldId: string) => ($('#' + fieldId) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value.trim()
    if (!id && !val('jt') && !val('url')) {
      const error = $('#linkError')
      if (error) { error.className = 'error on'; error.textContent = 'Enter a job title or a posting link.' }
      $('#jt')?.focus()
      return
    }
    const u = val('url')
    const info = u ? postingInfo(u) : null
    if (u && !info) { showLinkError('Use a valid web link.'); return }
    if (u && s.jobs.some(j => j.id !== id && j.url && postingKey(j.url) === postingKey(u))) {
      showLinkError('You already saved this link in another job.')
      return
    }
    const ver = val('currentV')
    const data: SavedJob = {
      ...moveJob(item, val('stage')),
      title: val('jt') || info?.title || item.title || 'Job posting',
      company: val('co') || info?.company || '',
      source: info?.source || '',
      placeholder: !val('jt') && !!info?.placeholder,
      date: val('when') || item.date,
      notes: val('notes'),
      ver,
      url: info?.url || '',
      next: val('next'),
      id: item.id,
      score: s.ver.find(e => e.id === ver)?.score ?? item.score
    }
    if (storeData('jobs', [data, ...s.jobs.filter(j => j.id !== data.id)])) {
      if (id && s.page === 'jobs') { dialog.close(); bindRecords() }
      else { s.filter = 'All'; s.search = ''; go(s.page === 'dashboard' ? 'dashboard' : 'jobs') }
      notify(storedNotice(id ? 'Job updated.' : 'Job added.'))
    }
  }
}

// Keep the job history, including the score at the time of application.
function changeVersion(version: SavedVersion, name?: string): string | undefined {
  if (!s.ver.includes(version)) return accountError(Error('conflict'))
  const ver = name ? s.ver.map(row => row === version ? {...row, name} : row)
    : s.ver.filter(row => row !== version)
  const jobs = name ? s.jobs : s.jobs.map(job => job.ver === version.id ? {...job, ver: ''} : job)
  if (!accountState.user) {
    try { Backups.saveGuestRestore(localStorage, s.owner, s, {ver, jobs}) }
    catch (e) { return accountError(e) }
  }
  Object.assign(s, {ver, jobs})
  if (!name) {
    if (s.pref === version.id) s.pref = ''
    if (s.rememberId === version.id) s.rememberId = ''
  }
  if (accountState.user) queueWorkspace()
}

function removeRow(key: 'jobs' | 'ver', id: string): void {
  const version = key === 'ver' && s.ver.find(row => row.id === id)
  if (key === 'ver' && !version) return
  confirmBox(
    version ? 'Delete saved version?' : 'Delete this job?',
    version ? 'This removes the version and its drafts ' + accountLocation() + '. Linked jobs and notes will stay in the tracker.'
      : 'This removes the job and notes saved ' + accountLocation() + '.',
    () => {
      if (version) {
        const error = changeVersion(version)
        if (error) { notify(error); return }
      } else if (!storeData('jobs', s.jobs.filter(v => v.id !== id))) return
      bindRecords()
      notify(storedNotice('Deleted.'))
    },
    'Delete'
  )
}
