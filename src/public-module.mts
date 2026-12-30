// Portable builds embed the payload. The web app pins each optional file and
// only ever requests its fixed public path, without user data or credentials.
const assets = {pdfModules: './pdf-reader.json', careerTools: './career-tools.json'}

export async function publicModule(doc: Document, id: keyof typeof assets, load = fetch): Promise<unknown> {
  if (doc.readyState === 'loading') {
    await new Promise<void>(resolve => doc.addEventListener('DOMContentLoaded', () => resolve(), {once: true}))
  }
  const payload = JSON.parse(doc.getElementById(id)?.textContent || 'null')
  if (typeof payload === 'string' || Array.isArray(payload)) return payload
  const pin = payload?.integrity
  if (typeof pin !== 'string' || !/^sha256-[A-Za-z0-9+/]{43}=$/.test(pin)) throw Error('Invalid module.')
  const response = await load(assets[id], {
    integrity: pin, mode: 'same-origin', credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) throw Error('Module unavailable.')
  return response.json()
}
