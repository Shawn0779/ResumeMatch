// Read public application resources only. No names, credentials or resume text
// are needed to compare deployments or check the Firebase redirect domain.
import {readFile} from 'node:fs/promises'
import {validFirebaseConfig} from '../src/firebase-accounts.mts'

const github = new URL('https://shawn0779.github.io/ResumeMatch/')
const account = new URL('https://resumematch-app.pages.dev/')
const local = await readFile('index.html')
const preparing = process.argv.includes('--preflight')
const options = {cache:'no-store', redirect:'error', credentials:'omit'}

async function get(url) {
  const response = await fetch(url, {...options, signal: AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('HTTP ' + response.status)
  return response
}

async function check(label, run) {
  try {
    const success = await run()
    if (!success) process.exitCode = 1
    console.log(success ? 'PASS' : 'MISMATCH', label)
  } catch (error) {
    process.exitCode = 1
    // Avoid logging configuration fields or request URLs.
    const reason = /^HTTP \d+$/.test(error.message) ? error.message : 'unavailable'
    console.error('ERROR', label, reason)
  }
}

async function samePage(site) {
  const res = await get(site)
  return local.equals(Buffer.from(await res.arrayBuffer()))
}

await Promise.all([
  check('GitHub Pages matches index.html', () => samePage(github)),
  // Cloudflare may still be on the previous release during preflight.
  preparing ? check('Cloudflare package matches index.html', async () =>
    local.equals(await readFile('pages/index.html')))
    : check('Cloudflare Pages matches index.html', () => samePage(account)),
  check('Firebase configuration and authorized sign-in domain', async () => {
    const config = validFirebaseConfig(await (await get(new URL('firebase.web.json', account))).json())
    if (!config) return false
    const path = preparing ? 'pages/firebase.web.json' : 'firebase.web.json'
    const expected = await readFile(path,'utf8').catch(e => {
      if (preparing || e.code !== 'ENOENT') throw e
      return null
    })
    if (expected) {
      const localConfig = validFirebaseConfig(JSON.parse(expected))
      if (!localConfig || Object.keys(config).some(key => localConfig[key] !== config[key])) return false
    }
    const project = new URL('https://identitytoolkit.googleapis.com/v1/projects')
    project.searchParams.set('key',config.apiKey)
    const metadata = await (await get(project)).json()
    return Array.isArray(metadata.authorizedDomains) && metadata.authorizedDomains.includes(account.hostname)
  })
])
