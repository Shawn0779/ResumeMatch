const {WorkspaceUI, Documents, postingURL, postingInfo, linkFromText, postingKey, transferLink, resumeCharacterLimit, jobCharacterLimit, resumeLimitMB, pdfPageLimit} = BrowserApp
let resumeAppearance = WorkspaceUI.loadAppearance()
function applyAppearance(style: typeof resumeAppearance): boolean {
  resumeAppearance = style
  return WorkspaceUI.saveAppearance(style)
}
function downloadApplication(resume: string, letter: string): void {
  Documents.downloadApplication(resume, letter, resumeAppearance)
}
function downloadDoc(text: string, name: string): void {
  const resume = name === 'rewrite' || name.startsWith('resume')
  Documents.downloadDoc(text, name, notify, resume ? resumeAppearance : undefined)
}
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null
const h = (str: unknown) => String(str ?? '').replace(/[&<>"']/g, t => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[t] ?? t))
const icon = (k: string, w = 18) => '<svg aria-hidden="true" class="i" width="' + w + '" height="' + w + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + (V.icons[k] || '') + '</svg>'
const btn = (a: string, l: string, i?: string | null, c = 'btn', v: string | number = '') => '<button type="button" data-act="' + a + '" class="' + c + '" data-value="' + h(v) + '">' + (i ? icon(i) : '') + l + '</button>'
const box = (k: string) => '<span class="iconbox">' + icon(k, 21) + '</span>'
const main = $('#root')!
const dialog = $('#dialog') as HTMLDialogElement
const standalone = !HOSTED || location.protocol === 'file:' || location.protocol === 'blob:'
const localPython = standalone && location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname) &&
  !!document.querySelector('meta[name="resumematch-local"][content="python"]')
const {studioName, choices, wordLabel, claimHints, validResume, validText} = WorkspaceUI
const pageView = WorkspaceUI.mount(main, $('#nav')!, V.icons, spring)
const {stages, moveJob} = BrowserApp
const demoResume = `Jordan Lee
jordan@example.com · (213) 555-0172 · Los Angeles, CA

SUMMARY
Product designer with four years of experience creating accessible web and mobile experiences for small businesses.

EXPERIENCE
Product Designer | Solstice Commerce | 2023 – Present
• Redesigned the merchant onboarding flow, increasing completion by 24%.
• Built a design system in Figma with 68 reusable components for web and mobile products.
• Partnered with engineering and product teams to launch a new checkout flow.
• Conducted 18 customer interviews to identify friction in the mobile shopping experience.

UX Designer | West Studio | 2021 – 2023
• Responsible for creating wireframes and prototypes in Figma for a mobile marketplace.
• Led usability testing with 12 participants and presented findings to stakeholders.
• Worked with developers to improve accessibility and simplify site navigation.

EDUCATION
Bachelor’s degree in Interaction Design, 2021

SKILLS
Figma, prototyping, user research, design systems, accessibility, interaction design, Agile`
const demoJob = `Product Designer at Northstar

We’re looking for a product designer to improve our mobile shopping experience.

Responsibilities
• Design accessible web and mobile experiences in Figma.
• Conduct user research and usability testing to improve checkout.
• Partner with engineering and product teams to ship new features.
• Build prototypes and maintain our design system.

Required qualifications
• 3+ years of product design experience.
• Strong communication and stakeholder management skills.
• Experience with A/B testing and data visualization.
• Familiarity with SQL is a plus.`
const s: AppState = {
  page: 'scan', editing: null, r: '', j: '', file: '', mode: 'file', report: null, tab: 0, tool: 'rewrite',
  details: {}, drafts: {}, ver: [], jobs: [], filter: 'All', search: '', pref: null, rememberId: '',
  sample: false, access: {cloud: false, signed: false, email: ''}, owner: 'offline', token: 0
}
let delay: ReturnType<typeof setTimeout> | undefined
function notify(t: string): void {
  const e = $('#toast')
  if (!e) return
  e.textContent = t
  e.classList.add('show')
  clearTimeout(delay)
  delay = setTimeout(() => e.classList.remove('show'), 3700)
}
dialog.addEventListener('close', () => { if (!dialog.open) pageView.closeDialog() })
// Rebuild menus from current workspace data. Keep only navigation state,
// never old markup, input values or references to detached forms.
const menuNames = {profile:'settings', security:'Security & data', help:'Help'}
type SheetMenu = keyof typeof menuNames
const menuTrail: {menu: SheetMenu; from?: string; scroll?: number}[] = []
function modal(title: string, body: string | ((slot: HTMLElement) => void), wide = false, menu?: SheetMenu): void {
  pageView.closeDialog()
  cancelScan()
  const switching = dialog.open
  if (switching) { activeGeneration?.(); sheet.stop(); drag = null }
  const render = typeof body === 'function' ? body : null
  if (!switching) menuTrail.length = 0
  const previous = menu && menuTrail.find(entry => entry.menu === menu)
  if (previous) menuTrail.length = menuTrail.indexOf(previous)
  const parent = menuTrail.at(-1)?.menu
  if (menu) menuTrail.push({menu})
  const back = parent ? '<button type="button" class="round sheetBack" data-act="' + parent + '" aria-label="Back to ' + h(menuNames[parent]) + '">' + icon('chevron-left', 22) + '</button>' : ''
  const settings = menuTrail[0]?.menu === 'profile'
  dialog.className = wide ? 'wide' : settings ? 'settings' : ''
  if (settings && previous) dialog.classList.add('returning')
  dialog.innerHTML = '<div class="row">' + back + '<h2 id="dlgTitle">' + title + '</h2><button data-act="close" class="round" aria-label="Close dialog">' + icon('x', 21) + '</button></div>' + (render ? '<div id="dialogBody"></div>' : body)
  if (render) render($('#dialogBody')!)
  openSheet(switching)
  if (previous) {
    dialog.scrollTop = previous.scroll || 0
    if (previous.from) dialog.querySelector<HTMLElement>('[data-act="' + previous.from + '"]')?.focus({preventScroll:true})
  }
}
function confirmBox(title: string, explain: string, action: () => void, label = 'Remove', style = 'danger'): void {
  modal(title, '<p>' + explain + '</p><div class="tools end">' + btn('close', 'Cancel') + btn('yes', label, null, style) + '</div>')
  const yes = $('#dialog [data-act="yes"]') as HTMLButtonElement | null
  if (yes) yes.onclick = () => { dialog.close(); action() }
}
function storeData<K extends 'jobs' | 'ver'>(key: K, rows: AppState[K]): boolean {
  if (accountState.user) {
    s[key] = rows
    queueWorkspace()
    return true
  }
  try {
    localStorage.setItem('rm3:' + s.owner + ':' + key, JSON.stringify(rows))
    s[key] = rows
    return true
  } catch {
    notify('Storage is full or unavailable. Export a copy before closing.')
    return false
  }
}
function readData(): void {
  if (accountState.user) return
  for (const key of ['jobs', 'ver'] as const) {
    try {
      const val = JSON.parse(localStorage.getItem('rm3:' + s.owner + ':' + key) || '[]')
      s[key] = Array.isArray(val) ? val : []
    } catch {
      s[key] = []
    }
  }
}
function clearScan(keepWorker = false): void {
  if (!keepWorker) releaseWorker()
  s.lab = undefined
  cancelScan()
  Object.assign(s, {r: '', j: '', file: '', mode: 'file', editing: null, report: null, tool: 'rewrite', tab: 0, details: {}, drafts: {}, sample: false, pref: null, rememberId: '', token: s.token + 1})
  checkpointDrafts()
}
// Editing inputs is reversible until a replacement scan succeeds.
function inputs(): EditingInputs { return s.editing || s }
function fieldChange(): void { cancelScan(); s.token++ }
function go(page: AppPage, top = true): void {
  if (dialog.open) { activeGeneration?.(); sheet.stop(); drag = null; dialog.close() }
  renderPage(page, top)
}
function renderPage(page: AppPage, top: boolean): void {
  cancelScan()
  reportProps = reviewReport = reviewPhase = null
  if (page === 'studio' || page === 'scan') page = s.report && !s.editing ? 'studio' : 'scan'
  s.page = page
  paintAccount()
  main.className = page === 'scan' ? 'home' : ''
  document.title = WorkspaceUI.pageTitle(page, s.tool)
  pageView.begin(page)
  if (page === 'scan') {
    inputErrors = {r: '', j: ''}
    renderScan()
  } else if (page === 'studio') bindStudio()
  else bindRecords()
  if (top) {
    window.scrollTo(0, 0)
    const title = $('main h1')
    if (title) { title.tabIndex = -1; title.focus({preventScroll: true}); title.style.outline = '0' }
  }
}
let inputErrors: {r: string; j: string} = {r: '', j: ''}
function renderScan(): void {
  const input = inputs()
  pageView.scan({
    resume: input.r, job: input.j, paste: input.mode === 'text', filename: input.file, editing: !!s.editing,
    cloud: accountState.user?.kind === 'cloud', errors: inputErrors,
    onFile: loadFile, onText: updateText
  })
}
function updateText(key: 'r' | 'j', text: string): void {
  inputs()[key] = text
  fieldChange()
  inputErrors[key] = ''
  renderScan()
}
function progress(button: HTMLButtonElement | null, message: string): void {
  if (!button) return
  button.disabled = !!message
  if (message) {
    button.dataset.progress = message
    button.setAttribute('aria-label', message)
    button.setAttribute('aria-busy', 'true')
  } else {
    delete button.dataset.progress
    button.removeAttribute('aria-label')
    button.removeAttribute('aria-busy')
  }
}
async function loadFile(f: File): Promise<void> {
  const input = inputs()
  const priorText = input.r
  cancelScan()
  const button = $('[data-act="analyze"]') as HTMLButtonElement | null
  if (!button || button.disabled) return
  progress(button, 'Reading resume…')
  try {
    const text = await Documents.parseFile(f)
    if (!button.isConnected) return
    if (input.r !== priorText) { notify('Your typing was kept. Choose the file again to replace it.'); return }
    input.r = Documents.importedResume(text)
    input.file = f.name
    input.mode = 'text'
    fieldChange()
    go(s.page, false)
    notify('Resume ready. Check the extracted text before scanning.')
  } catch (e) {
    if (!button.isConnected) return
    inputErrors.r = (e instanceof Error && e.message) || 'Unable to read the file. Paste the resume text instead.'
    renderScan()
  } finally {
    if (button.isConnected) {
      progress(button, '')
      const file = $('#file') as HTMLInputElement | null
      if (file) file.value = ''
    }
  }
}
interface PendingScan { cancel(): void }
let pendingScan: PendingScan | null = null
// Keep only the idle engine between successful scans. Cut references to the
// previous inputs and callbacks before the next task can take ownership.
let idleWorker: Worker | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
function releaseWorker(): void {
  clearTimeout(idleTimer)
  idleWorker?.terminate()
  idleWorker = undefined
}
function restWorker(worker: Worker): void {
  worker.onmessage = worker.onerror = null
  idleWorker = worker
  idleTimer = setTimeout(releaseWorker, 30000)
}
window.addEventListener('pagehide', releaseWorker)
let reviewTimer: ReturnType<typeof setTimeout> | undefined
function cancelScan(): void {
  clearTimeout(reviewTimer)
  if (pendingScan) pendingScan.cancel()
}
function matchInBackground(
  r: string,
  j: string,
  onComplete: (result: ReturnType<typeof scan>) => void,
  button: HTMLButtonElement | null = $('[data-act="analyze"]') as HTMLButtonElement | null,
  failed: (message: string) => void = notify
): void {
  cancelScan()
  const token = s.token
  if (typeof Worker === 'undefined' || !URL.createObjectURL) {
    let result: ReturnType<typeof scan>
    try { result = scan(r, j) } catch { failed('Could not compare these inputs. Try shorter sections.'); return }
    onComplete(result)
    return
  }
  progress(button, s.page === 'studio' || !j.trim() ? 'Scanning…' : 'Comparing experience…')
  main.setAttribute('aria-busy', 'true')
  let worker: Worker | undefined
  let url: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const task: PendingScan = {
    cancel() {
      if (pendingScan !== task) return
      pendingScan = null
      worker?.terminate()
      if (url) URL.revokeObjectURL(url)
      clearTimeout(timer)
      main.removeAttribute('aria-busy')
      if (button?.isConnected) progress(button, '')
    }
  }
  pendingScan = task
  const finish = (result: ReturnType<typeof scan>, reuse = false) => {
    if (pendingScan !== task) return
    if (reuse && worker) {
      restWorker(worker)
      worker = undefined
    }
    task.cancel()
    if (token === s.token) onComplete(result)
  }
  const fallback = () => {
    if (pendingScan !== task) return
    try { finish(scan(r, j)) }
    catch { task.cancel(); failed('Could not compare these inputs. Try shorter sections.') }
  }
  try {
    if (idleWorker) {
      clearTimeout(idleTimer)
      worker = idleWorker
      idleWorker = undefined
    } else {
      const code = '"use strict";const {scan}=(' + buildEngine.toString() + ')();onmessage=e=>postMessage(scan(...e.data))'
      url = URL.createObjectURL(new Blob([code], {type: 'text/javascript'}))
      worker = new Worker(url)
    }
    worker.onmessage = e => finish(e.data, true)
    worker.onerror = e => { e.preventDefault(); fallback() }
    timer = setTimeout(() => { if (pendingScan === task) { task.cancel(); failed('Comparison timed out. Try shorter sections.') } }, 15000)
    worker.postMessage([r, j])
  } catch { fallback() }
}
function scanInputs(): void {
  const {r, j, file, mode} = inputs()
  const hasJob = !!j.trim()
  const resumeOk = validResume(r)
  const jobOk = !hasJob || validText(j)
  inputErrors.r = resumeOk ? '' : 'Upload a resume or paste at least 25 characters and four words.'
  inputErrors.j = jobOk ? '' : 'Use at least 25 characters and four words, or clear the job description.'
  renderScan()
  if (!resumeOk || !jobOk) { ($('.invalid textarea') || $('.invalid .drop'))?.focus(); return }
  if (s.editing && r === s.r && file === s.file) {
    if (j.trim() === s.j.trim()) { backToStudio(); return }
    scanPosting(j.trim())
    return
  }
  const start = () => analyze({r, j: hasJob ? j : '', file, mode})
  if (s.editing && Object.keys(s.drafts).length) {
    confirmBox('Replace this scan?', 'The new inputs will replace the current report and drafts. Saved versions will stay available.', start, 'Scan again', 'primary')
    return
  }
  start()
}
interface StagedScan {
  r: string
  j: string
  file?: string
  mode?: 'file' | 'text'
  sample?: boolean
  details?: Partial<AppState['details']>
  drafts?: DraftMap
  pref?: string | null
  rememberId?: string
}
function analyze(staged: StagedScan, done?: () => void, tool: StudioTool = staged.j.trim() ? 'match' : 'rewrite', baseline?: DraftMap): void {
  if (dialog.open) { sheet.stop(); drag = null; dialog.close() }
  matchInBackground(staged.r, staged.j, result => {
    const doc = staged.drafts?.rewrite
    const finish = () => {
      clearScan(true)
      Object.assign(s, staged, {report: result, tool})
      const name = lines(s.r)[0] || ''
      s.details = {
        title: result.metadata.title,
        company: result.metadata.company,
        name: /^[\p{L}.' -]{3,46}$/u.test(name) && !sections.test(name) ? name : '',
        detail: '',
        ...s.details
      }
      checkpointDrafts(baseline)
      go('studio')
      done?.()
    }
    if (tool === 'match' && doc && doc.text !== staged.r && validResume(doc.text)) {
      matchInBackground(doc.text, staged.j, review => { reviewedDrafts.set(doc, review); finish() })
      return
    }
    finish()
  })
}
function scanPosting(j: string): void {
  // New draft objects keep a cached score for the previous posting out of this scan.
  const {r, file, sample, details, drafts} = s
  analyze(
    {r, j, file, sample, mode: 'text', details: {name: details.name}, drafts: structuredClone(drafts)},
    () => { if (Object.keys(drafts).some(key => key !== 'rewrite')) notify('Drafts kept. Choose Refresh draft to update a document.') },
    undefined, rememberedScan() ? drafts : draftBaseline
  )
}
function sample(): void { analyze({r: demoResume, j: demoJob, mode: 'text', sample: true}) }
function edit(): void {
  if (s.report && !s.editing) s.editing = {r: s.r, j: s.j, file: s.file, mode: 'text'}
  go('scan')
}
function backToStudio(): void { s.editing = null; go('scan') }
function dirtyDemo(): void {
  if (s.r || s.j) confirmBox('Use the example instead?', 'The sample will replace your current inputs. Your saved versions will stay available.', sample, 'Load sample')
  else sample()
}
