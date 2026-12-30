import {lstatSync, readdirSync} from 'node:fs'
import {sections} from './public-site.mjs'

export const appFiles = [
  'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png',
  'pdf-reader.json', 'career-tools.json', 'robots.txt', 'sitemap.xml', '404.html', 'guides.css', 'match-preview.png',
  ...sections.map(path=>path+'index.html')
]
export const publicFiles = ['index.html', 'offline.html', '_headers', 'firebase.web.json', ...appFiles]

// The direct upload and the ZIP have the same public allowlist.
export function checkPagesDirectory(dir) {
  const allowed = new Set(publicFiles)
  if (!lstatSync(dir).isDirectory()) throw Error('Use a regular Pages output directory.')
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    if (entry.isDirectory() && sections.includes(entry.name+'/')) {
      const files = readdirSync(dir+'/'+entry.name,{withFileTypes:true})
      if (files.every(f=>f.isFile() && f.name==='index.html')) continue
    }
    if (!entry.isFile() || !allowed.has(entry.name)) {
      throw Error('Unexpected file or link in the Pages output directory. Review the directory before deploying.')
    }
  }
}
