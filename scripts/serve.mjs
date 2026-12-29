import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {appFiles} from './pages-files.mjs'
const config=readFileSync(new URL('../pages/firebase.web.json',import.meta.url))
const html=readFileSync(new URL('../pages/index.html',import.meta.url))
const types = {css:'text/css',png:'image/png',js:'application/javascript',webmanifest:'application/manifest+json',
 json:'application/json',txt:'text/plain',xml:'application/xml',html:'text/html; charset=utf-8'}
const server=createServer((req,res)=>{
 let file=req.url.split('?')[0].slice(1)
 if(file && appFiles.includes(file+'/index.html')){
  res.writeHead(301,{Location:'/'+file+'/'});res.end();return
 }
 if(file.endsWith('/')) file+='index.html'
 if(['offline','offline.html'].includes(file)&&['GET','HEAD'].includes(req.method)){
  res.writeHead(200,{'Content-Type':types.html,'Content-Disposition':'attachment; filename="ResumeMatch.html"'})
  res.end(req.method==='HEAD'?undefined:readFileSync(new URL('../pages/offline.html',import.meta.url)));return
 }
 if(appFiles.includes(file)&&['GET','HEAD'].includes(req.method)){
  const mime=types[file.split('.').at(-1)]
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache'})
  res.end(req.method==='HEAD'?undefined:readFileSync(new URL('../pages/'+file,import.meta.url)));return
 }
 if(file==='firebase.web.json'&&['GET','HEAD'].includes(req.method)){
 res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:config);return
 }
 if(!['GET','HEAD'].includes(req.method)||!['','index.html'].includes(file)){
 res.writeHead(404,{'Content-Type':types.html})
 res.end(req.method==='GET'?readFileSync(new URL('../pages/404.html',import.meta.url)):null);return
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'})
 res.end(req.method==='GET'?html:null)
})
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+server.address().port+'/'))
