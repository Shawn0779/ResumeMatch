interface InstallRequest extends Event {
  prompt(): Promise<unknown>
}

function setupInstall(): void {
  if (!standalone || localPython || !window.isSecureContext ||
    !/^https?:$/.test(location.protocol) || !/\/(index\.html)?$/.test(location.pathname)) return
  const button = $<HTMLButtonElement>('#installApp')
  if (!button) return
  for (const [rel, href] of [['manifest','./manifest.webmanifest'],['apple-touch-icon','./icon-192.png']] as const) {
    if (document.querySelector('link[rel="' + rel + '"]')) continue
    const link = document.createElement('link')
    link.rel = rel
    link.href = href
    document.head.append(link)
  }
  let request: InstallRequest | null = null
  let ready = false
  let installed = matchMedia('(display-mode: standalone)').matches
  const label = () => {
    button.hidden = false
    button.textContent = installed ? 'Offline access' : 'Install app'
  }
  label()
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    request = event as InstallRequest
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    request = null
    label()
    notify('ResumeMatch installed.')
  })
  button.onclick = async () => {
    if (request && !installed) {
      const pending = request
      request = null
      try { await pending.prompt(); return } catch { /* Show browser instructions instead. */ }
    }
    modal(installed ? 'Offline access' : 'Install ResumeMatch',
      (installed ? '' : '<p><b>iPhone or iPad</b></p><p>In Safari, choose Share, then Add to Home Screen. Turn on Open as Web App if offered and tap Add.</p>' +
        '<p><b>Desktop or Android</b></p><p>Open your browser menu and look for Install app, Add to Home Screen or Add to Dock. The options depend on your browser.</p>') +
      '<p><b>' + (ready ? 'Offline scanning is ready' : 'Offline scanning is not confirmed yet') + '</b></p>' +
      '<p>The offline copy includes the scanner and PDF reader. Sign-in and sync need a connection. Save or export your work before switching browsers or devices.</p>')
  }
  if ('serviceWorker' in navigator) {
    const register = () => navigator.serviceWorker.register('./sw.js', {scope: './', updateViaCache: 'none'})
      .then(() => navigator.serviceWorker.ready)
      .then(reg => { ready = reg.scope === new URL('./',location.href).href })
      .catch(() => { /* Storage may be disabled. Online scanning still works. */ })
    if (document.readyState === 'complete') void register()
    else window.addEventListener('load', register, {once: true})
  }
}
setupInstall()
