import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {buildSync,transformSync} from 'esbuild'
import {createHash} from 'node:crypto'
import {account,metadata,robots,sitemap} from './public-site.mjs'
import {resources} from '../src/guides/content.mjs'
import {render} from '../src/guides/render.mjs'

const read=file=>readFileSync('src/'+file,'utf8')
// These scripts share their top-level names. Only shorten local identifiers.
const stripTs=file=>transformSync(read(file),{loader:'ts',target:'es2022',charset:'utf8',
 minifyIdentifiers:true,minifyWhitespace:true,minifySyntax:true}).code
function bundle(entry,globalName){
 const {outputFiles}=buildSync({
  entryPoints:['src/'+entry], globalName, bundle:true, write:false, format:'iife',
  platform:'browser', target:'es2022', charset:'utf8', minify:true,
  ...(entry==='browser.mts' && {
   inject:['./scripts/jsx.mjs'], jsxFactory:'jsxElement', jsxFragment:'jsxFragment',
   tsconfigRaw:{compilerOptions:{jsx:'react'}}
  }),
  define:{'process.env.NODE_ENV':'"production"'}
 })
 return outputFiles[0].text
}

// Keep the engine in a single serializable function for both inline and worker scans.
const engine=bundle('engine.mts','engine')
const browser=bundle('browser.mts','BrowserApp')
// Keep optional tools offline without parsing their JavaScript at startup.
// The factory receives the workspace's React runtime when a sheet first opens.
const career=buildSync({
 entryPoints:['src/ui/career.tsx'], bundle:true, write:false, format:'esm',
 platform:'browser', target:'es2022', charset:'utf8', minify:true,
 tsconfigRaw:{compilerOptions:{jsx:'react'}},
 define:{CAREER_CSS:JSON.stringify(transformSync(read('ui/career.css'),{loader:'css',minify:true,target:'es2022'}).code)}
}).outputFiles[0].text
const theme=buildSync({
 entryPoints:['src/appearance.mts'], bundle:true, write:false, format:'iife',
 platform:'browser', target:'es2022', minify:true
}).outputFiles[0].text
const app=['main.ts','appearance-ui.ts','motion.ts','report.ts',
 'records.ts','account-ui.ts','backup-ui.ts','actions.ts','install.ts']
 .map(stripTs).join('\n')
const source=`function buildEngine(){
${engine}
return engine
}
const {answerFeedback,scan,jobMeta,lines,tailored,workLines,rewriteLine,recommendations,formatChecks,found,sections,titlecase,claims:scannerClaims}=buildEngine()
${browser}
const {directions,excerptDirection,instruction}=BrowserApp
${app}`
new Function(source)

const {pdf,license:readerLicense,...vendor}=JSON.parse(read('vendor.json'))
const profileEditor=bundle('guides/profile.mts','ProfileEditor')
const lens=read('ui/lens.svg')
const guideGlass=lens+'<script>'+bundle('guides/glass.mts','GuideGlass')+'</script>'
for(const page of resources){
 mkdirSync(page.slug,{recursive:true})
 writeFileSync(page.slug+'/index.html',render(page,account,theme,vendor.icons,profileEditor,guideGlass))
}
const iconLicense=readerLicense.slice(readerLicense.indexOf('\nlucide\n'),readerLicense.indexOf('\nBootstrap Icons')).trim()
writeFileSync('guides.css','/*! '+iconLicense+' */\n'+transformSync(read('palette.css')+'\n'+read('guides/style.css'),{loader:'css',minify:true,target:'es2022'}).code)
// Icons are referenced by literal name in the bundled UI and shared scripts.
// Keep the complete licensed source available for later additions.
for(const name of Object.keys(vendor.icons)){
 if(!source.includes(JSON.stringify(name))&&!source.includes("'"+name+"'")) {
  delete vendor.icons[name]
  continue
 }
 // Adjacent plain strokes share the icon's styling. An absolute M starts
 // an independent subpath, whereas a relative m needs its own origin.
 vendor.icons[name]=vendor.icons[name].replace(/(?:<path d="[^"]+"\/>){2,}/g,
   group=>group.replace(/"\/><path d="(?=M)/g,''))
}
const license=readFileSync('node_modules/react/LICENSE','utf8')
// Keep every license in the artifact, outside the startup JavaScript.
const credits=readerLicense+'\n\nReact, React DOM and Scheduler\n'+license
const styles=(...files)=>transformSync(files.map(read).join('\n'),{loader:'css',minify:true,target:'es2022'}).code
const style=styles('palette.css','base.css','workspace.css','controls.css','accounts.css')
const workspace=styles('ui/review.css','ui/match-report.css','ui/comparison.css','ui/workspace.css')
const finish=styles('ui/application.css','ui/glass.css')
const reader=JSON.stringify(pdf).replace(/</g,'\\u003c')
const tools=JSON.stringify(career).replace(/</g,'\\u003c')
const pin=data=>'sha256-'+createHash('sha256').update(data).digest('base64')
const integrity=pin(reader)
const toolsIntegrity=pin(tools)
const markup=read('markup.html').replace('<!-- Rim filter -->',()=>lens)
const compiled=(hosted,web=false)=>markup
 .replace('<!-- Public metadata -->',()=>web?metadata(markup):'')
 .replace('/* THEME */',()=>theme)
 .replace('/* STYLE */',()=>style)
 .replace('/* WORKSPACE */',()=>workspace)
 .replace('/* FINISH */',()=>finish)
 .replace('/* PDF */',()=>web?JSON.stringify({integrity}):reader)
 .replace('/* CAREER */',()=>web?JSON.stringify({integrity:toolsIntegrity}):tools)
 .replace('/* CREDITS */',()=>JSON.stringify(credits).replace(/</g,'\\u003c'))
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
const web=compiled(false,true)
writeFileSync('index.html',web)
writeFileSync('pdf-reader.json',reader)
writeFileSync('career-tools.json',tools)
writeFileSync('robots.txt',robots)
writeFileSync('sitemap.xml',sitemap)
// Renew the offline shell when any of its public assets change.
const revision=createHash('sha256').update(web)
for(const path of ['manifest.webmanifest','icon-192.png','icon-512.png']) revision.update(readFileSync(path))
writeFileSync('sw.js',read('offline.js').replace('READER_INTEGRITY',integrity)
 .replace('TOOLS_INTEGRITY',toolsIntegrity).replace('BUILD_VERSION',revision.digest('hex').slice(0,16)))
console.log('Built GitHub Pages, standalone HTML and the Worker entry point.')
