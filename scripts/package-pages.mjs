// Build the public site from a strict allowlist of assets. No server secrets.
import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {dirname} from 'node:path'
import './assemble.mjs'
import {accountPage} from './public-site.mjs'
import {appFiles,publicFiles,checkPagesDirectory} from './pages-files.mjs'
const dir=fileURLToPath(new URL('../pages/',import.meta.url))
mkdirSync(dir,{recursive:true})
const publicKeys=['apiKey','appId','projectId','authDomain']
let config={}
if(existsSync('firebase.web.json')){
 const source=JSON.parse(readFileSync('firebase.web.json','utf8'))
 if(source.private_key||source.client_email||source.type==='service_account')throw Error('Use the public Web app configuration. Service credentials are forbidden.')
 if(!publicKeys.every(k=>typeof source[k]==='string'&&source[k].trim())||
    !/^[a-z][a-z0-9-]{4,29}$/.test(source.projectId)||source.authDomain!==source.projectId+'.firebaseapp.com')throw Error('Check the Firebase Web application configuration.')
 config=Object.fromEntries(publicKeys.map(k=>[k,source[k]]))
}
if(process.argv.includes('--account')){
 if(!config.apiKey)throw Error('Account deployment needs firebase.web.json. The site was not uploaded.')
 checkPagesDirectory(dir)
}
writeFileSync(dir+'index.html',accountPage(readFileSync('index.html','utf8'),config.projectId))
copyFileSync('standalone/ResumeMatch.html',dir+'offline.html')
writeFileSync(dir+'firebase.web.json',JSON.stringify(config))
copyFileSync('_headers',dir+'_headers')
for(const path of appFiles) {
 mkdirSync(dirname(dir+path),{recursive:true})
 copyFileSync(path,dir+path)
}
if(process.argv.includes('--zip')){
 const result=spawnSync('zip',['-q','-X','-',...publicFiles],{cwd:dir,maxBuffer:8e6})
 if(result.status!==0)throw Error('Install zip or upload the contents of pages directly.')
 writeFileSync('ResumeMatch-Cloudflare.zip',result.stdout)
}
console.log('Public build ready. Cloudflare account mode is '+(config.apiKey?'Firebase.':'local profiles until Firebase is configured.'))
