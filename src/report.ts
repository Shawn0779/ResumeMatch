type ReportProps = Parameters<typeof pageView.match>[1]
type ReviewPhase = 'ready' | 'updating' | 'invalid'
type ReviewFilter = 'All' | 'Add' | 'Remove' | 'Improve'

let reportProps: ReportProps | null = null
let reviewReport: ReturnType<typeof scan> | null = null
let reviewPhase: ReviewPhase | null = null

function bindReport(): void {
  const report = activeReport()
  reportProps = {
    report,
    originalScore: report === s.report ? null : s.report!.score,
    priorities: recommendations(report),
    examples: localPython ? workLines(activeResume()) : null,
    onLocate: currentReview() ? locateEvidence : null
  }
  chooseTab(s.tab)
}

function chooseTab(value: string | number): void {
  const index = Number(value)
  if (!reportProps || !Number.isInteger(index) || index < 0 || index > 3) return
  s.tab = index
  pageView.match(studioProps(), reportProps, index)
}

function inputField(label: string, id: string, value = '', p = '', type = 'text', req = false, max = 110): string {
  return `<label>${label}<input class="input" type="${type}" id="${id}" value="${h(value)}" maxlength="${max}" placeholder="${h(p)}" ${req ? 'required' : ''}></label>`
}

// Drafts are replaced on edit, so shallow copies keep the last checkpoint
// independent of the bounded undo trail without copying text on every key.
let draftBaseline: DraftMap = {}
let detailBaseline: AppState['details'] = {}
function checkpointDrafts(drafts: DraftMap = s.drafts): void {
  draftBaseline = {...drafts}
  detailBaseline = {...s.details}
}
function unsavedEdits(): boolean {
  if (s.editing && (s.editing.r !== s.r || s.editing.j !== s.j)) return true
  if (!s.report) return !!(s.r.trim() || s.j.trim())
  if (rememberedScan()) return false
  return (Object.keys(s.drafts) as DraftTool[]).some(key => s.drafts[key]?.text !== draftBaseline[key]?.text)
    || (Object.keys(s.details) as (keyof AppState['details'])[]).some(key => s.details[key] !== detailBaseline[key])
}
function checkpointText(): string | undefined {
  return rememberedScan() ? undefined : draftBaseline[draftTool()]?.text
}
function revertDraft(): void {
  const original = draftBaseline[draftTool()]
  if (dialog.open || s.page !== 'studio' || s.tool === 'match' || !original || rememberedScan() || draft().text === original.text) return
  commitDraft(original.text, original.source)
  $('#draft')?.focus({preventScroll:true})
  notify('Draft restored. Use Undo to return to your edits.')
}

let editorRevision = 0
function commitDraft(text: string, source: string): void {
  const previous = draft()
  s.drafts[draftTool()] = BrowserApp.rememberEdit(previous, {text, source})
  go('studio', false)
  saveDraftChanges()
}

function restoreEdit(redo: boolean): void {
  if (s.page !== 'studio' || s.tool === 'match' || dialog.open) return
  const next = BrowserApp.stepDraft(draft(), redo)
  if (!next) return
  cancelScan()
  s.drafts[draftTool()] = next
  editorRevision++
  if (s.tool === 'rewrite') {
    reviewPhase = null
    reviewDraft()
  } else renderWriting()
  saveDraftChanges()
  $('#draft')?.focus({preventScroll:true})
  notify(redo ? 'Edit redone.' : 'Edit undone.')
}

// The report is a view, never a fifth document stored alongside the drafts.
function draftTool(): DraftTool { return s.tool === 'match' ? 'rewrite' : s.tool }
function draft(key: DraftTool = draftTool()): DraftEntry {
  const existing = s.drafts[key]
  if (existing) return existing
  const text = key === 'rewrite' ? s.r : writingDraft(key)
  return draftBaseline[key] = s.drafts[key] = {text, source: key === 'rewrite' ? 'Original' : 'Local draft'}
}

// Keep draft reviews in memory, separate from the source scan and saved records.
const reviewedDrafts = new WeakMap<DraftEntry, ReturnType<typeof scan>>()
let reviewFilter: ReviewFilter = 'All'

function scoreDetails(): void {
  if (!s.report || s.page !== 'studio' || (s.tool==='rewrite' && !currentReview())) return
  const report = activeReport()
  modal('Score review', slot => pageView.career(slot, {
    mode:'score', kind:s.tool==='rewrite' ? 'resume' : 'match', report,
    resume:activeResume(), job:s.j,
    slider:track=>WorkspaceUI.tabSlider(track,spring),
    locate:currentReview() ? index=>{
      if (currentReview()!==report) return
      dialog.close()
      openTool('rewrite')
      selectDraftLine(index)
    } : undefined
  }), true)
}

function studioContext(): string {
  return [s.details.title, s.details.company].filter(Boolean).join(' · ') || s.file || (s.j ? 'Targeted resume' : 'Resume only')
}

function studioProps(): Parameters<typeof pageView.match>[0] {
  return {
    tool: s.tool,
    sample: s.sample,
    hasJob: !!s.j.trim(),
    context: studioContext(),
    usingOriginal: s.tool !== 'rewrite' && !currentReview(),
    memory: accountState.user ? {active: !!rememberedScan(), location: accountLocation()} : null
  }
}

function openTool(key: StudioTool, button?: HTMLButtonElement): void {
  if (!s.report || key === s.tool || !choices.some(([id]) => id === key) || (key === 'match' && !s.j.trim())) return
  const switchView = () => {
    const inBar = button?.closest('.studioTools')
    s.tool = key
    go('studio', !inBar)
    if (inBar) ($('.studioTools [aria-pressed="true"]') as HTMLElement | null)?.focus({preventScroll: true})
  }
  if (key === 'rewrite') { switchView(); return }
  withCurrentScore(switchView)
}

// A quick switch, save or job action can beat the editor's automatic rescan.
function withCurrentScore(next: () => void): void {
  const doc = s.drafts.rewrite
  if (!doc || currentReview() || !validResume(doc.text)) { next(); return }
  matchInBackground(doc.text, s.j, result => {
    acceptReview(doc, result)
    next()
  }, $('[data-act="reviewDraft"]') as HTMLButtonElement | null)
}

function acceptReview(doc: DraftEntry, result: ReturnType<typeof scan>): void {
  reviewedDrafts.set(doc, result)
  if (s.page === 'studio' && s.tool === 'rewrite') showReview(result)
  const saved = rememberedScan()
  if (saved && saved.score !== result.score) saveDraftChanges()
}

function currentReview(): ReturnType<typeof scan> | undefined {
  const doc = s.drafts.rewrite
  return !doc || doc.text === s.r ? s.report ?? undefined : reviewedDrafts.get(doc)
}

function activeReport(): ReturnType<typeof scan> { return currentReview() || s.report! }
function activeResume(): string { return activeReport() === s.report ? s.r : s.drafts.rewrite!.text }
function writingDraft(key: DraftTool): string {
  return tailored(activeReport(), activeResume(), s.j, s.details)[key]
}

function filterReview(kind: string): void {
  if (!currentReview() || !['All', 'Add', 'Remove', 'Improve'].includes(kind)) return
  reviewFilter = kind as ReviewFilter
  renderReview();
  ($('#advice [data-value="' + kind + '"]') as HTMLElement | null)?.focus({preventScroll: true})
}

function renderReview(): void {
  const doc = draft('rewrite')
  pageView.review(studioProps(), {
    report: reviewReport || s.report!,
    before: s.report!,
    originalText: s.r,
    original: doc.text === s.r ? null : s.report!.ats.score,
    text: doc.text,
    checkpoint: checkpointText(), onDraft: updateDraft,
    filter: reviewFilter,
    phase: reviewPhase || 'ready',
    ...BrowserApp.historyState(doc), revision: editorRevision,
    ai: !!(s.access.cloud || globalThis.LanguageModel)
  })
}

function showReview(result: ReturnType<typeof scan>): void {
  reviewReport = result
  reviewPhase = 'ready'
  if (!result.ats.items.some(x => x.kind === reviewFilter)) reviewFilter = 'All'
  renderReview()
}

function reviewDraft(defer = false, force = false): void {
  cancelScan()
  const doc = draft('rewrite')
  const text = doc.text
  const existing = currentReview()
  if (!force && existing) { showReview(existing); return }
  const valid = validResume(text)
  const phase: ReviewPhase = valid ? 'updating' : 'invalid'
  if (phase !== reviewPhase) {
    reviewPhase = phase
    renderReview()
  }
  if (!valid) return
  const run = () => matchInBackground(text, s.j, result => {
    if (s.page !== 'studio' || s.tool !== 'rewrite' || doc !== s.drafts.rewrite) return
    acceptReview(doc, result)
  }, $('[data-act="reviewDraft"]') as HTMLButtonElement | null)
  if (defer) reviewTimer = setTimeout(run, 650)
  else run()
}

dialog.addEventListener('close', () => {
  // A modal cancels a pending worker. Resume only when this draft is still active.
  if (!dialog.open && s.page === 'studio' && s.report && s.tool === 'rewrite' && !pendingScan && !currentReview()) reviewDraft(true)
})

function handleSuggestion(value: string | number, apply: boolean): void {
  const item = currentReview()?.ats.items[Number(value)]
  if (!item) return
  const text = draft().text
  const rows = text.split('\n')
  const i = item.index
  if (apply && i >= 0 && item.replacement !== null) {
    if (item.replacement) rows[i] = item.replacement
    else rows.splice(i, 1)
    const next = rows.join('\n')
    if (!validResume(next)) { notify('Keep at least four words and 25–40,000 characters in the draft.'); return }
    commitDraft(next, 'Edited draft')
    notify('Draft updated. You can undo this edit.')
    return
  }
  selectDraftLine(i)
}

function selectDraftLine(i:number): void {
  const text = ($('#draft') as HTMLTextAreaElement).value
  const rows = text.split('\n')
  const start = i < 0 ? text.length : rows.slice(0, i).join('\n').length + (i ? 1 : 0)
  selectDraftText(start, start + (rows[i]?.length ?? 0))
}

function locateEvidence(line: string): void {
  if (!currentReview() || !line) return
  openTool('rewrite')
  const field = $('#draft') as HTMLTextAreaElement
  const start = field.value.indexOf(line)
  if (start < 0) { notify('The draft has changed. Rescan it to refresh your report.'); return }
  selectDraftText(start, start + line.length)
}

function selectDraftText(start: number, end: number): void {
  const field = $('#draft') as HTMLTextAreaElement
  const text = field.value
  // Measure the prefix at the editor's actual wrap width, including empty lines.
  const mirror = document.createElement('div')
  const style = getComputedStyle(field)
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', pointerEvents: 'none', top: '0', left: '0',
    width: field.clientWidth + 'px', padding: style.padding, font: style.font, lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', tabSize: style.tabSize
  })
  mirror.textContent = text.slice(0, start)
  const marker = document.createElement('span')
  marker.textContent = '|'
  mirror.append(marker)
  document.body.append(mirror)
  const offset = marker.offsetTop
  mirror.remove()
  field.focus({preventScroll: true})
  field.setSelectionRange(start, end)
  field.scrollTop = Math.max(0, offset - field.clientHeight / 3)
  field.scrollIntoView({block: 'center'})
}

function targetJob(): void {
  modal(s.j ? 'Change job posting' : 'Add a job posting', '<p>Compare your resume with this posting. Your original and drafts stay intact. You can refresh each draft for the new role.</p><form id="targetForm"><label>Job description<textarea class="input" id="targetText" rows="7" maxlength="22000" required>' + h(s.j) + '</textarea></label><p class="error on" role="alert" id="targetError"></p><div class="tools end">' + btn('close', 'Cancel') + '<button type="submit" class="primary">Scan for this job</button></div></form>')
  const form = $('#targetForm') as HTMLFormElement
  form.onsubmit = e => {
    e.preventDefault()
    const j = ($('#targetText') as HTMLTextAreaElement).value.trim()
    if (!validText(j)) {
      const err = $('#targetError')
      if (err) err.textContent = 'Paste a job description with at least 25 characters and four words.'
      return
    }
    if (j === s.j.trim()) { closeSheet(); return }
    scanPosting(j)
  }
  ($('#targetText') as HTMLTextAreaElement).focus()
}

function bindStudio(): void {
  if (s.tool === 'match') { bindReport(); return }
  if (s.tool !== 'rewrite') { renderWriting(); return }
  draft('rewrite')
  reviewFilter = 'All'
  const existing = currentReview()
  reviewReport = existing || s.report
  if (existing) showReview(existing)
  else reviewDraft()
}

function renderWriting(): void {
  const doc = draft()
  const entry = choices.find(([id]) => id === s.tool)
  if (!entry) return
  const [tool, iconName, title] = entry
  if (tool === 'match' || tool === 'rewrite') return
  pageView.write(studioProps(), {
    tool, icon: iconName, title,
    details: {title: s.details.title ?? '', company: s.details.company ?? '', name: s.details.name ?? '', detail: s.details.detail ?? ''},
    draft: doc, ...BrowserApp.historyState(doc), revision: editorRevision,
    ai: !!(s.access.cloud || globalThis.LanguageModel), cloud: s.access.cloud,
    checkpoint: checkpointText(), onDraft: updateDraft, onDetail: updateDetail
  })
}

function updateDetail(key: keyof AppState['details'], value: string): void {
  cancelScan()
  s.details[key] = value
  if (key === 'title' || key === 'company') renderWriting()
  saveDraftChanges()
}

function updateDraft(text: string, type: string, end: number): void {
  const previous = draft()
  if (previous.text === text) return
  cancelScan()
  const {undo,redo} = BrowserApp.historyState(previous)
  s.drafts[draftTool()] = BrowserApp.rememberEdit(previous, {text,source:'Edited draft'}, type, end)
  // A new edit ends the redo branch even while the previous scan is pending.
  if (s.tool === 'rewrite') {
    if (redo || !undo) reviewPhase = null
    reviewDraft(true)
  } else if (redo || !undo) renderWriting()
  saveDraftChanges()
}

function refreshDraft(): void {
  const act = () => { commitDraft(writingDraft(draftTool()), 'Local draft'); notify('Draft refreshed. You can undo this change.') }
  if (s.drafts[draftTool()]?.source !== 'Local draft') confirmBox('Refresh this draft?', 'This will replace the current draft with a new local version.', act, 'Replace draft')
  else act()
}

function polishText(text: string): string {
  // Keep line structure, indentation, contact details and numeric claims intact.
  return text.split(/\r?\n/).map(line => {
    if (/@|https?:\/\/|www\.|\t|\|/i.test(line)) return line
    return line.trimEnd().replace(/(\S) {2,}(?=\S)/g, '$1 ')
      .replace(/\b([Ii])n order to\b/g, (_, c: string) => c === 'I' ? 'To' : 'to')
      .replace(/\b([Dd])ue to the fact that\b/g, (_, c: string) => c === 'D' ? 'Because' : 'because')
      .replace(/\b([Oo])n a (daily|weekly|monthly|yearly) basis\b/g, (_, c: string, period: string) => c === 'O' ? titlecase(period) : period)
  }).join('\n').replace(/\n{3,}/g, '\n\n')
}

function compareDraft(): void {
  modal('Compare resume', slot => pageView.compare(slot, {
    original: s.r, draft: draft('rewrite').text, before: s.report!, after: currentReview() || null
  }), true)
}

function reviewPolish(edited = polishText(draft().text), source = 'Edited draft'): void {
  const original = draft().text
  const tool = s.tool
  const token = s.token
  if (!original.trim() && source === 'Edited draft') { notify('Write or refresh your draft first.'); return }
  const note = edited === original
    ? 'No wording or spacing changes suggested. You can edit the draft below.'
    : source === 'Edited draft'
      ? 'Review these wording and spacing edits.'
      : 'Check the suggestions from ' + source + ' for accuracy. Your current draft is unchanged.'
  modal('Review draft edits', '<p>' + note + '</p><details class="beforeEdit"><summary>Current draft · ' + wordLabel(original) + icon('chevron-down') + '</summary><div class="compareText">' + h(original) + '</div></details><label>Suggested draft<textarea class="input" id="polishedDraft" rows="9" maxlength="40000">' + h(edited) + '</textarea></label><p id="claimHint" class="claimHint" role="status"></p><div class="tools end">' + btn('close', 'Cancel') + '<button type="button" class="primary" id="applyPolish">Apply changes</button></div>', true)
  const field = $('#polishedDraft') as HTMLTextAreaElement
  const apply = $('#applyPolish') as HTMLButtonElement
  const hint = $('#claimHint')!
  const update = () => {
    const text = field.value
    apply.disabled = !text.trim() || text === original || text.length > resumeCharacterLimit
    hint.textContent = text.length > resumeCharacterLimit ? 'Shorten this draft to 40,000 characters.' : claimHints(original, text)
  }
  field.oninput = update
  update()
  apply.onclick = () => {
    if (token !== s.token || tool !== s.tool || apply.disabled || !field.value.trim() || draft().text !== original) return
    commitDraft(field.value, field.value === edited ? source : 'Edited draft')
    notify('Changes applied. You can undo this edit.')
  }
}

interface DraftSection { start: number; end: number; body: string }
function draftSections(text: string): DraftSection[] {
  // Use complete lines when possible. Preserve every delimiter around each edit.
  const parts: DraftSection[] = []
  for (let pos = 0; pos < text.length;) {
    let end = Math.min(pos + 2300, text.length)
    if (end < text.length) {
      const line = text.lastIndexOf('\n', end - 1)
      const word = text.lastIndexOf(' ', end - 1)
      if (line > pos + 700) end = line + 1
      else if (word > pos + 700) end = word + 1
      else if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? '')) end--
    }
    const raw = text.slice(pos, end)
    const body = raw.trim()
    const start = pos + raw.indexOf(body)
    if (body) parts.push({start, end: start + body.length, body})
    pos = end
  }
  return parts
}

function prepared(body: string, section = false): string {
  const remove = (t: string) => t.replace(/[\w.+-]+@[\w.-]+\.\w+/g, '[email]').replace(/(?:\+?\d[\d ().-]{7,}\d)/g, '[phone]')
  const draftText = remove(body)
  const role = remove([s.details.title, s.details.company, s.details.detail].filter(Boolean).join(' · ')).slice(0, 800)
  const context = 'TARGET ROLE\n' + role + '\nJOB POSTING\n' + remove(s.j).slice(0, 5000)
  const evidence = section || s.tool === 'rewrite' ? '' : '\nRESUME\n' + remove(activeResume()).slice(0, 6000)
  const header = section ? 'DRAFT EXCERPT' : 'DRAFT'
  return header + '\n' + draftText + '\n\n' + (context + evidence).slice(0, 15000 - header.length - draftText.length - 3)
}

async function aiOptions(): Promise<void> {
  const cap = globalThis.LanguageModel
  const initial = draft()
  const tool = s.tool
  const token = s.token
  let state = 'unavailable'
  try { if (cap) state = await cap.availability({expectedOutputs: [{type: 'text', languages: ['en']}]}) } catch {}
  if (s.page !== 'studio' || s.tool !== tool || s.token !== token || draft() !== initial || dialog.open) return
  const local = ['available', 'downloadable', 'downloading'].includes(state)
  if (!local && !s.access.cloud) {
    reviewPolish()
    notify('No AI model is available here. Reviewing local edits instead.')
    return
  }
  const parts = draftSections(initial.text)
  if (!parts.length) { notify('Write or refresh your draft first.'); return }
  const section = parts.length > 1
  const chooser = section
    ? '<label class="partLabel">Section to polish<select id="aiSection">' +
      parts.map((p, i) => '<option value="' + i + '">' + (i + 1) + ' of ' + parts.length + ' · ' + h(p.body.slice(0, 38)) + '…</option>').join('') +
      '</select></label>'
    : ''
  modal('Review AI input', '<p>' + (section ? 'Work on one section at a time. The rest of your draft stays intact. ' : '') + 'Remove private details before continuing. You’ll review each suggestion before applying it.</p>' + chooser + '<textarea aria-label="Text for AI" id="aiPayload" class="input" rows="10" maxlength="15000"></textarea><p class="meta">' + (local ? (state === 'available' ? 'On-device processing stays in this browser.' : 'On-device processing may download a large language model to this device. ') : '') + (s.access.cloud ? ' The cloud option sends only this text and the editing instructions to Cloudflare Workers AI. Up to 5 requests per account daily, subject to a shared daily cap.' : '') + '</p><div class="tools end">' + (local ? btn('aiLocal', 'Use on-device AI', 'laptop', 'primary') : '') + (s.access.cloud ? btn('aiCloud', 'Send to Cloudflare', 'sparkles', 'primary') : '') + '</div><p role="status" class="error" id="aiMsg"></p>', true)
  const input = $('#aiPayload') as HTMLTextAreaElement
  const picker = section ? $('#aiSection') as HTMLSelectElement : null
  const edits = new Map<number, string>()
  let index = 0
  const display = () => {
    input.value = edits.get(index) ?? prepared(parts[index]!.body, section)
    input.scrollTop = 0
  }
  if (picker) {
    picker.onchange = () => {
      edits.set(index, input.value)
      index = Number(picker.value)
      display()
    }
  }
  display()
}

let activeGeneration: (() => void) | null = null
async function generate(cloud: boolean): Promise<void> {
  const tool = s.tool
  const payloadEl = $('#aiPayload') as HTMLTextAreaElement
  const payload = payloadEl.value.trim()
  const tok = s.token
  const initial = draft()
  const partList = draftSections(initial.text)
  const section = partList.length > 1
  const picker = section ? $('#aiSection') as HTMLSelectElement : null
  const part = partList[Number(picker?.value || 0)]
  if (!payload || !part) { payloadEl.focus(); return }
  if (picker) picker.disabled = true
  payloadEl.readOnly = true
  const controller = new AbortController()
  const signal = controller.signal
  const cancel = () => controller.abort()
  activeGeneration = cancel
  const label = $('#aiMsg')!
  label.className = 'meta'
  label.textContent = 'Preparing a draft…'
  dialog.querySelectorAll<HTMLButtonElement>('.tools button').forEach(b => { b.disabled = true })
  let model: {prompt(text: string, options?: unknown): Promise<string>; destroy(): void} | undefined
  try {
    let out = ''
    if (cloud) out = (await post<{text: string}>('write', {text: payload, tool, section}, signal)).text
    else {
      model = await globalThis.LanguageModel!.create({
        signal, expectedOutputs: [{type: 'text', languages: ['en']}],
        initialPrompts: [{role: 'system', content: instruction}]
      })
      if (signal.aborted) return
      const promptDir = section ? excerptDirection : (directions as Record<string, string>)[tool] ?? ''
      out = await model.prompt(promptDir + '\n' + payload, {signal})
    }
    if (signal.aborted || !dialog.open || !label.isConnected || s.token !== tok || draft() !== initial || tool !== s.tool) return
    if (!out?.trim()) throw Error('No text was returned. Keep the local draft or retry.')
    activeGeneration = null
    const next = initial.text.slice(0, part.start) + out.trim() + initial.text.slice(part.end)
    reviewPolish(next, cloud ? 'Cloudflare AI' : 'On-device AI')
  } catch (e) {
    if (signal.aborted) return
    label.className = 'error on'
    label.textContent = cloud ? (e instanceof Error ? e.message : 'Service unavailable.') : 'The on-device model could not process this request. Try shortening the text.'
    label.parentElement?.querySelectorAll<HTMLButtonElement>('.tools button').forEach(b => { b.disabled = false })
  } finally {
    if (activeGeneration === cancel) {
      activeGeneration = null
      if (picker) picker.disabled = false
      if (label.isConnected) payloadEl.readOnly = false
    }
    model?.destroy()
  }
}

function checkApplication(): void {
  if (!s.report) return
  const postingCompany = s.report.metadata.company
  modal('Before you apply', slot => pageView.readiness(slot, {
    resume:s.drafts.rewrite?.text ?? s.r, letter:s.drafts.letter?.text, onDownload:downloadApplication,
    company:s.details.company ?? '', postingCompany, hasJob:!!s.j.trim(),
    onCompany: name=>{
      updateDetail('company',name)
      if (s.tool === 'match') chooseTab(s.tab)
      else if (s.tool === 'rewrite') renderReview()
      const input = $('#dcompany') as HTMLInputElement | null
      if (input) input.value = name
    },
    onEdit: ({target,start=0,end=start})=>{
      if (target==='company') return
      if (s.tool===target) dialog.close()
      else { s.tool = target; go('studio',false) }
      selectDraftText(start,end)
    }
  }))
}

function printText(title: string, body: string): void {
  const target = $('#print')
  if (target) target.innerHTML = '<h2>' + h(title) + '</h2><div>' + h(body) + '</div>'
  window.print()
}

function printReport(): void {
  const a = activeReport()
  printText(
    'ResumeMatch · ' + (s.details.title || 'Match report') + ' · ' + a.score + '/100',
    [
      a.metrics.map(([k, n]) => k + ' ' + n + '%').join('     '),
      ...(a.seniority ? ['ROLE LEVEL\n' + a.seniority.target + ' role · ' + (a.seniority.resume?.line || 'No clear title level') + '\nTitle wording only. This does not change your score.'] : []),
      'SKILLS & QUALIFICATIONS\n' + (a.reqSkills.map(k => k.label + ' · ' + k.priority + ' · ' + k.support).join('\n') || 'No distinct skills detected'),
      'REQUIREMENTS\n' + a.evidence.map(e => [
        e.priority + ' · ' + e.status + ' — ' + e.need,
        e.duration?.summary, e.example || 'No matching line.',
        ...(e.duration?.dates.filter(line=>line!==e.example) ?? []),
        e.listed.length && 'Listed only · ' + e.listed.join(', '),
        e.gaps.length && 'Check for ' + e.gaps.join(', ')
      ].filter(Boolean).join('\n')).join('\n\n'),
      'TEXT CHECKS\n' + a.checks.map(t => t.label + ' — ' + (t.pass ? 'Passed' : t.tip)).join('\n'),
      'This is a text comparison. Hiring decisions depend on the employer.'
    ].join('\n\n')
  )
}

interface PracticeSession { need: string; answers: Map<string,string> }
// Practice responses remain in memory unless explicitly added to a draft.
const practiceSessions = new WeakMap<object, PracticeSession>()
function practice(): void {
  const report = activeReport()
  const doc = draft()
  const needs = BrowserApp.interviewPrompts(report.evidence, workLines(activeResume()), s.details.title || '', s.details.company || '')
  const state = practiceSessions.get(s.report!) || {need: '', answers: new Map<string,string>()}
  let index = Math.max(0, needs.findIndex(item => item.need === state.need))
  practiceSessions.set(s.report!, state)
  modal('Mock interview',
    '<div class="practiceNav"><button class="round" id="prevQ" aria-label="Previous question">' + icon('chevron-left') + '</button><b id="practiceStep" aria-live="polite"></b><button class="round" id="nextQ" aria-label="Next question">' + icon('chevron-right') + '</button></div>' +
    '<progress id="practiceProgress" aria-label="Questions answered" max="' + needs.length + '" value="0"></progress>' +
    '<div id="practicePrompt"></div><label for="answer" class="answerLabel">Your answer</label>' +
    '<textarea rows="5" id="answer" class="input" maxlength="3000" placeholder="Describe the situation, what you did and what changed."></textarea>' +
    '<div class="row"><small id="answerCount"></small><button class="primary" id="feedback">' + icon('sparkles') + 'Review answer</button></div>' +
    '<div id="coaching" role="status"></div><div class="row practiceActions"><button class="link" id="recap" aria-expanded="false" aria-controls="practiceSummary">Review session</button><button class="soft" id="continuePractice">Next question</button></div>' +
    '<div id="practiceSummary" hidden></div><small class="practiceHint">Answers stay in this scan until you reload or start over. Add an answer to your draft to keep it with a saved version.</small>' +
    '<div class="tools end">' + btn('close', 'Close') + '<button id="appendAnswer" class="soft">' + icon('plus') + 'Add to draft</button></div>', true)
  const field = $('#answer') as HTMLTextAreaElement
  const review = $('#feedback') as HTMLButtonElement
  const append = $('#appendAnswer') as HTMLButtonElement
  const output = $('#coaching')!
  const summary = $('#practiceSummary')!
  const recap = $('#recap') as HTMLButtonElement
  const next = $('#continuePractice') as HTMLButtonElement
  const current = () => needs[index]!
  const hideSummary = () => {
    summary.hidden = true
    summary.textContent = ''
    recap.setAttribute('aria-expanded','false')
  }
  const entry = () => 'Practice · ' + current().need + '\n' + field.value.trim()
  const update = () => {
    state.answers.set(current().need,field.value)
    const answered = needs.filter(item => state.answers.get(item.need)?.trim()).length
    ;($('#practiceProgress') as HTMLProgressElement).value = answered
    recap.textContent = 'Review session (' + answered + '/' + needs.length + ')'
    hideSummary()
    const text = field.value.trim()
    const included = !!text && doc.text.includes(entry())
    const count = $('#answerCount')
    if (count) count.textContent = wordLabel(text)
    review.disabled = !text
    append.disabled = !text || included
    append.textContent = included ? 'Already in draft' : 'Add to draft'
    output.innerHTML = ''
  }
  const display = () => {
    const {need, example, question, focus} = current()
    state.need = need
    const step = $('#practiceStep')
    if (step) step.textContent = 'Question ' + (index + 1) + ' of ' + needs.length
    ;($('#prevQ') as HTMLButtonElement).disabled = !index
    ;($('#nextQ') as HTMLButtonElement).disabled = index === needs.length - 1
    next.textContent = index === needs.length - 1 ? 'Finish interview' : 'Continue'
    const prompt = $('#practicePrompt')
    if (prompt) {
      prompt.innerHTML = '<small>' + h(focus) + '</small><h3>' + h(question) + '</h3><blockquote>' + h(need) + '</blockquote>' +
        (example ? '<details><summary>Show a related resume line' + icon('chevron-down') + '</summary><p>' + h(example) + '</p></details>' : '')
    }
    field.value = state.answers.get(need) || ''
    update()
  }
  const showSummary = () => {
    const items = needs.map(({need}, i) => {
      const answer = state.answers.get(need)?.trim()
      const rows = answer ? answerFeedback(need, answer) : []
      const suggestion = rows.find(row=>!row[0])?.[2]
      return '<button type="button" data-question="' + i + '"><b>' + (i+1) + '. ' + h(need) + '</b><span>' +
        (!answer ? 'Unanswered' : h(suggestion || 'You covered the role, your contribution and the outcome.')) + '</span></button>'
    })
    summary.innerHTML = '<h3>Session review</h3><p>Choose a question to revisit your answer.</p>' + items.join('')
    summary.hidden = false
    recap.setAttribute('aria-expanded','true')
    summary.scrollIntoView?.({block:'start'})
  }
  const ask = (i:number) => {
    if (!needs[i]) return
    index = i
    display()
    field.focus({preventScroll:true})
    dialog.scrollTop = 0
  }
  summary.onclick = event => {
    const target = (event.target as Element).closest<HTMLButtonElement>('[data-question]')
    if (target) ask(Number(target.dataset.question))
  }
  recap.onclick = () => { if (summary.hidden) showSummary(); else hideSummary() }
  next.onclick = () => { if (index === needs.length - 1) showSummary(); else ask(index+1) }
  ;($('#prevQ') as HTMLButtonElement).onclick = () => ask(index-1)
  ;($('#nextQ') as HTMLButtonElement).onclick = () => ask(index+1)
  field.oninput = update
  review.onclick = () => {
    const rows = answerFeedback(current().need, field.value)
    output.innerHTML = rows.map(([hit, label, tip]) => '<div class="checkRow ' + (hit ? 'good' : '') + '">' + icon(hit ? 'circle-check' : 'lightbulb', 20) + '<div><h3>' + label + '</h3><p>' + h(tip) + '</p></div></div>').join('')
    output.innerHTML += '<div class="followQuestion"><b>Follow-up question</b><p>' + h(BrowserApp.followUp(rows)) + '</p></div>'
    output.scrollIntoView?.({block: 'nearest'})
  }
  append.onclick = () => {
    if (activeReport() !== report || s.tool !== 'interview' || draft() !== doc || append.disabled) return
    const text = [doc.text.trimEnd(), entry()].filter(Boolean).join('\n\n')
    if (text.length > resumeCharacterLimit) { output.textContent = 'Shorten the draft or your response to stay within 40,000 characters.'; return }
    commitDraft(text, 'Edited draft')
    notify('Answer added to your prep notes.')
  }
  display()
}
