import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {buildSync,transformSync} from 'esbuild'

const read=file=>readFileSync('src/'+file,'utf8')
const stripTs=file=>transformSync(read(file),{loader:'ts',target:'es2022',charset:'utf8'}).code
function bundle(entry,globalName){
 const {outputFiles}=buildSync({
  entryPoints:['src/'+entry], globalName, bundle:true, write:false, format:'iife',
  platform:'browser', target:'es2022', minify:true, jsx:'automatic',
  define:{'process.env.NODE_ENV':'"production"'}
 })
 return outputFiles[0].text
}

// Keep the engine in a single serializable function for both inline and worker scans.
const engine=bundle('engine.mts','engine')
const browser=bundle('browser.mts','BrowserApp')
const theme=buildSync({
 entryPoints:['src/appearance.mts'], bundle:true, write:false, format:'iife',
 platform:'browser', target:'es2022', minify:true
}).outputFiles[0].text
const app=['main.ts','appearance-ui.ts','motion.ts','report.ts',
 'records.ts','account-ui.ts','backup-ui.ts','actions.ts']
 .map(stripTs).join('\n')
const source=`function buildEngine(){
${engine}
return engine
}
const {answerFeedback,scan,jobMeta,lines,tailored,workLines,rewriteLine,recommendations,formatChecks,found,sections,titlecase}=buildEngine()
${browser}
const {directions,excerptDirection,instruction}=BrowserApp
${app}`
new Function(source)

const {pdf,...vendor}=JSON.parse(read('vendor.json'))
const license=readFileSync('node_modules/react/LICENSE','utf8')
vendor.license+='\n\nReact, React DOM and Scheduler\n'+license
const style=['palette.css','base.css','workspace.css','controls.css','accounts.css','ui/match-report.css','ui/comparison.css'].map(read).join('\n')
const compiled=hosted=>read('markup.html')
 .replace('/* THEME */',()=>theme)
 .replace('/* STYLE */',()=>style)
 .replace('/* PDF */',()=>JSON.stringify(pdf).replace(/</g,'\\u003c'))
 .replace('/* SCRIPT */',()=>('(()=>{"use strict";const HOSTED='+hosted+',V='+JSON.stringify(vendor)+';\n'+source+'\n})();').replace(/<\/script/gi,'<\\/script'))

mkdirSync('worker',{recursive:true})
const workerCode=buildSync({
 entryPoints:['src/server.mts'], bundle:true, write:false, format:'esm',
 platform:'browser', target:'es2022',
 define:{HTML:JSON.stringify(compiled(true))}
}).outputFiles[0].text
writeFileSync('worker/index.js',workerCode)
mkdirSync('standalone',{recursive:true})
const standalone=compiled(false)
writeFileSync('standalone/ResumeMatch.html',standalone)
writeFileSync('index.html',standalone)
console.log('Built GitHub Pages, standalone HTML and the Worker entry point.')
