import {readFileSync} from 'node:fs'
import {transformSync} from 'esbuild'

// One lexical scope lets esbuild shorten identifiers shared across these scripts.
// Tests can capture internal handles before minification without shipping a test API.
export function appCode(epilogue = '') {
  const scripts = ['main.ts','appearance-ui.ts','motion.ts','report.ts',
    'records.ts','account-ui.ts','backup-ui.ts','actions.ts','install.ts']
  const body = scripts.map(file => readFileSync('src/' + file, 'utf8')).join('\n;\n')
  return transformSync('(() => {\n' + body + '\n;' + epilogue + '\n})()', {
    loader: 'ts', target: 'es2022', charset: 'utf8', minify: true
  }).code
}
