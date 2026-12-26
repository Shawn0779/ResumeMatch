// Run before the stylesheet so saved choices apply on the first paint.
;(() => {
  type AppearanceMode = 'light' | 'dark' | 'system'
  const key = 'resumematch.appearance'
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const root = document.documentElement
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  const valid = (mode: string | null | undefined): AppearanceMode =>
    mode === 'dark' || mode === 'light' ? mode : 'system'

  function draw(input: string | null | undefined) {
    const mode = valid(input)
    const tone = mode === 'system' ? (media.matches ? 'dark' : 'light') : mode
    root.dataset.appearance = mode
    root.dataset.theme = tone
    if (scheme) scheme.content = tone
    const current = mode === 'system' ? 'System (' + tone + ')' : mode.charAt(0).toUpperCase() + mode.slice(1)
    for (const field of document.querySelectorAll<HTMLInputElement>('input[data-theme-choice]')) {
      field.checked = field.value === mode
    }
    for (const trigger of document.querySelectorAll<HTMLElement>('[data-act="appearance"]')) {
      trigger.title = 'Appearance · ' + current
      trigger.setAttribute('aria-label', 'Change appearance. Current mode is ' + current)
    }
    for (const hint of document.querySelectorAll<HTMLElement>('[data-theme-hint]')) {
      hint.textContent = mode === 'system'
        ? 'Following this device’s ' + tone + ' appearance.'
        : 'Using ' + tone + ' mode on this device.'
    }
  }

  function read() {
    try {
      return localStorage.getItem(key)
    } catch {
      return 'system'
    }
  }

  draw(read())
  const changed = () => {
    if (root.dataset.appearance === 'system') draw('system')
  }
  if (media.addEventListener) media.addEventListener('change', changed)
  else media.addListener(changed)
  document.addEventListener('DOMContentLoaded', () => draw(root.dataset.appearance))
  document.addEventListener('change', event => {
    const target = event.target as Partial<HTMLInputElement> | null
    if (!target || typeof target.matches !== 'function' || !target.matches('input[data-theme-choice]')) return
    const mode = valid(target.value)
    draw(mode)
    try {
      localStorage.setItem(key, mode)
    } catch {}
  })
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) draw(read())
  })
  window.addEventListener('pageshow', changed)
})()
