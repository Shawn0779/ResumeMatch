import {act} from 'react'
import {createRoot} from 'react-dom/client'

// Each test owns its JSDOM window. Drain pending React work before closing it.
export function mountFixture(t, root) {
  const window = root.ownerDocument.defaultView
  globalThis.window = window
  const ui = createRoot(root)
  t.after(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    try {
      await act(async () => ui.unmount())
    } finally {
      delete globalThis.IS_REACT_ACT_ENVIRONMENT
      window.close()
      delete globalThis.window
    }
  })
  return ui
}
