async function post<T = Record<string, unknown>>(path: string, data: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  const r = await fetch('/api/' + path, {method: 'POST', signal, headers: {'content-type': 'application/json'}, body: JSON.stringify(data)})
  const result = await r.json() as T & {error?: string}
  if (!r.ok) throw Error(result.error || 'Service unavailable. Please try again.')
  return result
}

function about(key: 'privacy' | 'help' | 'learn' | 'profile' | 'licenses'): void {
  const content: Record<typeof key, [string, string]> = {
    privacy: ['Your data', `<p>Scans run in your browser. You choose which resume versions to save. A version includes your resume text, job description, details and drafts. Tracking a job saves the link, notes and application stage.</p>${localPython ? '<p><b>Related experience.</b> Only when you choose Find related examples, the local Python service compares the job requirements and resume lines shown under Review excerpts. It receives those excerpts and their positions, processes them on this computer and discards them after the request.</p>' : ''}<p>Your optional display name is separate from the text on your resume. Match Lab comparisons, follow-up messages and offer amounts stay in this tab. Guest names and records stay unencrypted in this browser. A device profile encrypts its own records with your password. Selecting Remember me also stores an unlock key in this browser for up to 30 days. Sign out before sharing this device.</p><p>When you use an online account, Firebase handles authentication and stores your profile name, saved versions and jobs for sync across devices. Guest and device records stay separate. Remember this scan saves the comparison and later draft edits automatically until you turn it off. Unsaved scans and original files are never synced.</p><p>${s.access.cloud ? 'Optional cloud writing sends only the text you review and writing instructions to Cloudflare. ' : ''}An exported backup is a readable file. Keep it private.</p>`],
    help: ['Using ResumeMatch', `<p>All tools are free forever. Scan, draft, track jobs and save versions as a guest. An online account lets you sync saved work across devices.</p><p><b>${studioName}.</b> Upload a text-based PDF, DOCX or TXT file up to ${resumeLimitMB} MB, or paste text. PDFs can have up to ${pdfPageLimit} pages. Scan your resume alone for an estimated ATS score and suggested edits, or add an optional job description (up to 22,000 characters) for a match report. Your resume can include up to 40,000 characters.</p>${$('#helpCopy')!.innerHTML}${localPython ? '<p><b>Related experience.</b> In Evidence, open Related experience and review the excerpts, then choose Find related examples. The local Python service looks for other lines about the same topic. These suggestions leave your score unchanged.</p>' : ''}<p><b>Track.</b> Drop a link on Job tracker from any screen, or paste it in the tracker. Entries save immediately. Use Edit to add notes, a follow-up date or a correction. In Board, drag a card or use the stage menu. Dashboard shows upcoming follow-ups and scans you chose to save.</p><p><b>Practice.</b> In Interview prep, choose Practice. Review an answer for a follow-up question or review the whole session. Answers stay in this scan unless you add them to the draft.</p><p><b>Appearance.</b> Use the sun, moon or display icon to choose Light, Dark or System. System follows the device, including automatic changes.</p><p><b>Prepare.</b> Save a version with its drafts, then attach it to a job. Under Versions, choose View to download the original or revised resume as a Word file. Guest saves stay in this browser. Sign in before saving to keep work in a profile. Turn on Remember this scan in your report to reopen it and keep draft edits automatically.</p><div class="tools">${btn('demo', 'Try sample scan', 'scan-line', 'primary') + btn('licenses', 'Credits', null, 'link')}</div>`],
    learn: ['How scoring works', `${$('#scoreCopy')!.innerHTML}`],
    profile: ['Your workspace', key === 'profile' ? profilePanel() : ''],
    licenses: ['Software credits', '<div class="pre">' + (key==='licenses' ? h(JSON.parse($('#credits')!.textContent!)) : '') + '</div>']
  }
  const [title, body] = content[key]
  modal(title, body, false, key === 'profile' || key === 'help' ? key : undefined)
}

async function action(a: string, v = '', b?: HTMLButtonElement): Promise<void> {
  switch (a) {
    case 'nav': go(v as AppPage); return
    case 'home': go('scan'); return
    case 'close': closeSheet(); return
    case 'analyze': scanInputs(); return
    case 'schedule':
      modal('Follow-ups', slot => pageView.career(slot, {
        mode:'schedule', jobs:s.jobs, today, formatDate:fmt, change:changeFollowUp
      }), true)
      return
    case 'lab': case 'follow': case 'offers': {
      const initial = inputs()
      const draft = !s.editing && s.drafts.rewrite?.text
      const cache = s.lab ??= {}
      modal({lab:'Match Lab',follow:'Draft a follow-up',offers:'Compare offers'}[a], slot => pageView.career(slot, {
        mode:a, cache, versions:s.ver, jobs:s.jobs, name:currentName(), selected:v,
        resume:draft && validResume(draft) ? draft : initial.r, job:initial.j,
        sample:!s.editing && s.sample, demoResume, demoJob,
        replacing:!!(s.report || initial.r || initial.j),
        parse:async file=>Documents.importedResume(await Documents.parseFile(file)),
        slider:track=>WorkspaceUI.tabSlider(track,spring),
        compare:(r,j,done,fail)=>matchInBackground(r,j,done,null,fail),
        stop:cancelScan,
        open:(r,j,sample)=>analyze({r,j,sample,mode:'text'},()=>{ s.lab = cache })
      }), true)
      return
    }
    case 'builder': {
      const initial = inputs()
      modal('Build a resume', slot => pageView.builder(slot, {
        replacing: !!initial.r.trim(),
        initial: resumeAppearance,
        onDownload: (text,style)=>Documents.downloadDoc(text,'resume',notify,style),
        onUse: (text,style) => {
          if (initial !== inputs()) return
          if (s.report && !s.editing) s.editing = {r: '', j: s.j, file: '', mode: 'text'}
          Object.assign(inputs(), {r: text, file: '', mode: 'text'})
          fieldChange()
          go('scan')
          $('#resume')?.focus({preventScroll: true})
          notify(applyAppearance(style) ? 'Resume ready. Review the text, then scan.' : 'Resume ready. Format saved for this session only.')
        }
      }), true)
      return
    }
    case 'reviewDraft': reviewDraft(false, true); return
    case 'scoreDetails': scoreDetails(); return
    case 'reviewFilter': filterReview(v); return
    case 'findIssue': handleSuggestion(v, false); return
    case 'fixIssue': handleSuggestion(v, true); return
    case 'targetJob': targetJob(); return
    case 'suggestRewrite': {
      const doc = draft()
      if (!validResume(doc.text)) { notify('Enter at least four words and 25–40,000 characters before rewriting.'); return }
      matchInBackground(doc.text, s.j, report => {
        if (s.page === 'studio' && s.tool === 'rewrite' && doc === s.drafts.rewrite) {
          acceptReview(doc, report)
          reviewPolish(tailored(report, doc.text, s.j, s.details).rewrite, 'Local draft')
        }
      }, b)
      return
    }
    case 'edit': if (dialog.open) dialog.close(); edit(); return
    case 'backToStudio': backToStudio(); return
    case 'text': inputs().mode = 'text'; go(s.page, false); ($('#resume') as HTMLElement | null)?.focus(); break
    case 'upload': if (!inputs().r) { inputs().mode = 'file'; go(s.page, false) } ($('#file') as HTMLElement | null)?.click(); break
    case 'clearJob': updateText('j', ''); ($('#job') as HTMLElement | null)?.focus(); break
    case 'removeText': Object.assign(inputs(), {r: '', file: '', mode: 'file'}); fieldChange(); go(s.page, false); break
    case 'paste': {
      const field = $('#job') as HTMLTextAreaElement | null
      try {
        const text = await navigator.clipboard.readText()
        if (!field?.isConnected || field.value) return
        if (!text) throw Error()
        updateText('j', text.slice(0, jobCharacterLimit))
        if (text.length > jobCharacterLimit) notify('The first ' + jobCharacterLimit.toLocaleString('en-US') + ' characters were pasted.')
      } catch {
        if (field?.isConnected) { field.focus(); notify('Paste the job description using your keyboard or device menu.') }
      }
      break
    }
    case 'demo': dirtyDemo(); return
    case 'reset': confirmBox('Start a new scan?', 'Unsaved inputs and drafts will be cleared. Your saved versions and jobs will remain.', () => { clearScan(); go('scan') }, 'Start over'); return
    case 'tab': chooseTab(v); return
    case 'tool': openTool(v as StudioTool, b); return
    case 'recheck': {
      const next = draft('rewrite').text.trim()
      if (!validResume(next)) { notify('Use a resume between 25 and 40,000 characters.'); return }
      confirmBox('Scan this revision?', 'This replaces the current resume and clears drafts tied to the previous text. Save a version first if you want to keep them.', () => {
        const old = s.report!.ats.score
        analyze({r: next, j: s.j, mode: 'text', sample: s.sample}, () => notify('ATS estimate changed from ' + old + ' to ' + s.report!.ats.score + '.'), 'rewrite')
      }, 'Rescan')
      return
    }
    case 'refresh': refreshDraft(); return
    case 'revertDraft': revertDraft(); return
    case 'undoDraft': case 'redoDraft': restoreEdit(a === 'redoDraft'); return
    case 'practice': practice(); return
    case 'compare': withCurrentScore(compareDraft); return
    case 'compareVersions': {
      const names = new Map<string,number>()
      const versions = s.ver.map(({r,j,drafts,name,date})=>{
        const label = name+' · '+fmt(date)
        const count = (names.get(label) || 0)+1
        names.set(label,count)
        return {r,j,drafts,name:count===1 ? label : label+' ('+count+')'}
      })
      if (s.report) {
        const current = {r:s.r, j:s.j, drafts:s.drafts, name:'Current scan'}
        // The first two entries are newest first. Prefer two saved snapshots
        // when available, otherwise compare the one save to the current scan.
        if (versions.length === 1) versions.unshift(current)
        else versions.push(current)
      }
      if (versions.length>1) modal('Compare versions', slot=>pageView.compareVersions(slot,{
        versions, scan:(r,j,done,fail)=>matchInBackground(r,j,done,null,fail), stop:cancelScan
      }),true)
      return
    }
    case 'polish': reviewPolish(); return
    case 'generate': await aiOptions(); return
    case 'aiLocal': case 'aiCloud': await generate(a === 'aiCloud'); return
    case 'print': printReport(); return
    case 'readiness': checkApplication(); return
    case 'format':
      modal('Resume format', slot=>pageView.format(slot, {
        text:draft('rewrite').text, style:resumeAppearance,
        onApply: style=>{
          const saved = applyAppearance(style)
          closeSheet()
          notify(saved ? 'Resume format saved on this device.' : 'Format saved for this session only.')
        }
      }),true)
      return
    case 'printDraft': {
      const target = $('#print')
      if (s.tool === 'rewrite' && target) {
        WorkspaceUI.printResume(target,draft().text,resumeAppearance)
        window.print()
        return
      }
      const label = choices.find(x => s.tool === x[0])?.[2] ?? 'Draft'
      printText(label, draft().text)
      return
    }
    case 'download': downloadDoc(draft().text, s.tool); return
    case 'copy':
      try { await navigator.clipboard.writeText(draft().text); notify('Copied draft.') }
      catch { ($('#draft') as HTMLTextAreaElement | null)?.select(); notify('Text selected. Use Copy on your device.') }
      break
    case 'save': withCurrentScore(saveVersion); return
    case 'renameV': saveVersion(v); return
    case 'viewV': viewVersion(v); return
    case 'restore': restore(v); return
    case 'delJ': case 'delV': removeRow(a === 'delJ' ? 'jobs' : 'ver', v); return
    case 'track': withCurrentScore(() => entry('', true)); return
    case 'trackNoLink': savePosting('', '', true, true); return
    case 'editJob': entry(v); return
    case 'manualJob': entry(''); return
    case 'dashboardStage': s.filter = v; s.search = ''; s.board = false; go('jobs'); return
    case 'board': s.board = true; s.search = ''; s.filter = 'All'; go('jobs'); return
    case 'jobView': s.board = v === 'board'; s.filter = 'All'; bindRecords(); return
    case 'filter': s.filter = v; go('jobs', false); return
    case 'calendar': Documents.downloadCalendar(v ? s.jobs.filter(job=>job.id===v) : s.jobs,notify); return
    case 'allJobs': s.filter = 'All'; s.search = ''; go('jobs', s.page !== 'jobs'); return
    case 'rememberScan': withCurrentScore(toggleRemember); return
    case 'signIn': showAccount(); return
    case 'importGuest': importGuest(); return
    case 'signOut': await logoutAccount(); return
    case 'reloadSaved': await refreshWorkspace(); return
    case 'retrySave': if (accountState.user) { await queueWorkspace(); about('profile') } return
    case 'appearance': appearanceDialog(); return
    case 'editName': editProfileName(); return
    case 'security': securityPanel(); return
    case 'forgetDevice': if (b) await forgetDevice(b); return
    case 'resetSigned': resetSigned(); return
    case 'profile': case 'help': case 'privacy': case 'learn': case 'licenses': about(a); return
    case 'restoreBackup': $('#backupFile')?.click(); return
    case 'backup': Documents.downloadBackup(s, today()); return
    case 'wipe': confirmBox('Clear this workspace?', 'Remove all saved versions, drafts and jobs ' + accountLocation() + ' and clear the current scan? ' + (!accountState.user && currentName() ? 'Your local display name will also be removed. ' : '') + (accountState.user?.kind === 'cloud' ? 'This affects all synced devices. ' : '') + 'This cannot be undone.', () => {
      clearScan()
      if (accountState.user) { s.ver = []; s.jobs = []; queueWorkspace() }
      else { storeData('ver', []); storeData('jobs', []); try { localStorage.setItem(localNameKey(), '') } catch {} }
      s.search = ''; s.filter = 'All'; const p = $('#print'); if (p) p.textContent = ''; go('scan'); notify(storedNotice('Workspace cleared.'))
    }, 'Clear everything'); return
  }
}

document.addEventListener('click', e => {
  const b = (e.target as Element | null)?.closest('button[data-act]') as HTMLButtonElement | null
  if (!b || b.disabled) return
  action(b.dataset.act ?? '', b.dataset.value || '', b).catch(() => notify('Could not finish that action. Check your input and try again.'))
})
document.addEventListener('change', e => {
  const target = e.target as HTMLSelectElement | null
  if (!target?.matches?.('select.stage')) return
  changeStage(target.dataset.id ?? '', target.value)
})
window.addEventListener('afterprint', () => { const p = $('#print'); if (p) p.textContent = '' })

async function loadHostAccount(): Promise<void> {
  try {
    const {signed, owner, email, cloud} = await post<{signed: boolean; owner: string | null; email: string; cloud: boolean}>('account')
    s.access = {signed, email, cloud}
    s.owner = owner || 'anonymous'
    readData()
    paintAccount()
  } catch { notify('Account service unavailable. You can keep using the local tools.') }
}

// Only explicit public entry points. A fragment never supplies user text.
const publicWeb = !localPython && /^https?:$/.test(location.protocol) && document.querySelector('link[rel="canonical"]')
const guideStart = publicWeb && /^#(build|sample|letter|interview|rewrite|scan)$/.exec(location.hash)?.[1]
if (standalone) readData()
go('scan', false)
if (standalone) configureAccounts()
else loadHostAccount()
if (publicWeb) {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.flinks a')) {
    link.href = './'+link.pathname.slice(1)+link.hash
  }
  if (guideStart) {
    history.replaceState(null,'',location.pathname+location.search)
    if (guideStart === 'build') void action('builder')
    else if (guideStart !== 'scan') analyze({r:demoResume,j:demoJob,mode:'text',sample:true},undefined,
      guideStart === 'letter' || guideStart === 'interview' || guideStart === 'rewrite' ? guideStart : 'match')
  }
}
