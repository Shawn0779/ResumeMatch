import {lstatSync, readdirSync} from 'node:fs'

// Wrangler sends an entire directory. A ZIP built from the three allowed
// files is safe even if someone left unrelated files in the output directory.
export function checkPagesDirectory(dir) {
  const allowed = new Set(['index.html', '_headers', 'firebase.web.json'])
  if (!lstatSync(dir).isDirectory()) throw Error('Use a regular Pages output directory.')
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    if (!entry.isFile() || !allowed.has(entry.name)) {
      throw Error('Unexpected file or link in the Pages output directory. Review the directory before deploying.')
    }
  }
}
