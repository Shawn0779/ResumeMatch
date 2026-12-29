// Read public application resources only. No names, credentials or resume text
// are needed to compare deployments or check the Firebase redirect domain.
import {readFile} from 'node:fs/promises'
import {appFiles} from './pages-files.mjs'
import {account,accountPage,github,productionProject} from './public-site.mjs'
import {validFirebaseConfig} from '../src/firebase-accounts.mts'

const local = await readFile('index.html')
const production = Buffer.from(accountPage(local.toString('utf8'),productionProject))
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
  if (site === account && (res.headers.get('x-frame-options') !== 'DENY' ||
      res.headers.get('referrer-policy') !== 'no-referrer' ||
      res.headers.get('x-content-type-options') !== 'nosniff')) return false
  const expected = site === account ? production : local
  return res.headers.get('content-type')?.includes('text/html') && expected.equals(Buffer.from(await res.arrayBuffer()))
}

async function sameAssets(site) {
  const matches = await Promise.all(appFiles.map(async path => {
    const expected = await readFile(path)
    if (!site) return expected.equals(await readFile('pages/' + path))
    if (path === '404.html') {
      // Check real routing, including the non-success status used by crawlers.
      const response = await fetch(new URL('launch-check-missing-page',site),
        {...options,signal:AbortSignal.timeout(20000)})
      return response.status === 404 && expected.equals(Buffer.from(await response.arrayBuffer()))
    }
    const res = await get(new URL(path.replace(/index\.html$/,''),site))
    if (path.endsWith('/index.html') && !res.headers.get('content-type')?.includes('text/html')) return false
    if (path.endsWith('.css') && !res.headers.get('content-type')?.includes('text/css')) return false
    if (path === 'pdf-reader.json' && !/application\/json/i.test(res.headers.get('content-type') || '')) return false
    if (path === 'sw.js' && !/javascript/i.test(res.headers.get('content-type') || '')) return false
    return expected.equals(Buffer.from(await res.arrayBuffer()))
  }))
  return matches.every(Boolean)
}

await Promise.all([
  check('Portable download matches the tested standalone app', async () => {
    const expected = await readFile('standalone/ResumeMatch.html')
    if (preparing) return expected.equals(await readFile('pages/offline.html'))
    const response = await get(new URL('offline',account))
    return /attachment.*ResumeMatch\.html/i.test(response.headers.get('content-disposition') || '') &&
      expected.equals(Buffer.from(await response.arrayBuffer()))
  }),
  check('GitHub app, search files and missing page match the build', () => sameAssets(github)),
  check('Cloudflare ' + (preparing ? 'package' : 'live') + ' app, search files and missing page match the build',
    () => sameAssets(preparing ? null : account)),
  check('GitHub Pages matches index.html', () => samePage(github)),
  // Cloudflare may still be on the previous release during preflight.
  preparing ? check('Cloudflare package matches the verified account homepage', async () =>
    production.equals(await readFile('pages/index.html')))
    : check('Cloudflare Pages matches the verified account homepage', () => samePage(account)),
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
