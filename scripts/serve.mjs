import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {appFiles} from './pages-files.mjs'
const config=readFileSync(new URL('../pages/firebase.web.json',import.meta.url))
const html=readFileSync(new URL('../standalone/ResumeMatch.html',import.meta.url))
const server=createServer((req,res)=>{
 const file=req.url.slice(1)
 if(appFiles.includes(file)&&['GET','HEAD'].includes(req.method)){
  const mime=file.endsWith('.png')?'image/png':file.endsWith('.js')?'application/javascript':'application/manifest+json'
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache'})
  res.end(req.method==='HEAD'?undefined:readFileSync(new URL('../pages/'+file,import.meta.url)));return
 }
 if(req.url==='/firebase.web.json'&&['GET','HEAD'].includes(req.method)){
 res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:config);return
 }
 if(!['GET','HEAD'].includes(req.method)||!['/','/index.html'].includes(req.url)){
 res.writeHead(404);res.end();return
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'})
 res.end(req.method==='GET'?html:null)
})
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+server.address().port+'/'))
