// Parse a posting entirely in the browser. Never load user-supplied pages or markup.
function postingURL(input: unknown): URL | null{
 let raw=String(input??'').trim()
 if(!raw||raw.length>8192||/[\s\\\u0000-\u001f<>"]/u.test(raw))return null
 if(!/^https?:\/\//i.test(raw)){
   if(!/^[^\s/:?#]+\.[^\s/:?#]+(?:[/?#]|$)/u.test(raw))return null
   raw='https://'+raw
 }
 try{
   const url=new URL(raw)
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.')||url.hostname.split('.').some(v=>!v)||url.hostname.endsWith('.local'))return null
   return url
 }catch{return null}
}
function linkFromText(text: unknown): string{
 const raw=String(text||'').trim()
 if(raw.length>50000)return ''
 const value=postingURL(raw)
 if(value)return value.href
 const match=raw.match(/(?:^|[\s<(\[])(https?:\/\/[^\s<>"\]]+)/ig)
 if(!match||match.length!==1)return ''
 const clean=match[0].trim().replace(/^[<(\[]/,'').replace(/[.,;!?]+$/,'')
 const stripped=(clean.match(/\)/g)||[]).length>(clean.match(/\(/g)||[]).length?clean.slice(0,-1):clean
 return postingURL(stripped)?.href||''
}
const simpleHost=(url: URL)=>url.hostname.toLowerCase().replace(/^www\./,'')
const hostIs=(host: string, suffix: string)=>host===suffix||host.endsWith('.'+suffix)
// A detail link and an application link can refer to the same job. Use the
// posting path for suggestions and identity, but keep the exact URL for opening.
function postingPath(u: URL){
 const parts=u.pathname.split('/').filter(Boolean)
 if(parts.length>1&&/^(?:apply|application|apply-now)$/i.test(parts.at(-1) || ''))parts.pop()
 return parts
}
function workdayDetails(host: string, path: string[]){
 const recruiting=hostIs(host,'myworkdaysite.com')?path.findIndex(p=>p.toLowerCase()==='recruiting'):-1
 const tenant=recruiting>=0?path[recruiting+1]:host.split('.')[0]
 const org=tenant&&!/^(?:wd\d*|myworkdayjobs|myworkdaysite)$/i.test(tenant)?tenant:''
 const slug=path.at(-1)||''
 const match=slug.match(/(?:^|_)((?:[a-z]{1,4}[-_]?)?\d{3,}(?:[-_]\d+)*)$/i)
 return {org,id:match?.[1]||'',slug:match?slug.slice(0,match.index):slug}
}
function postingKey(link: string){
 const u=postingURL(link)
 if(!u)return ''
 const host=simpleHost(u)
 const lower=new Map([...u.searchParams].map(([k,v])=>[k.toLowerCase(),v]))
 const path=postingPath(u),route=u.pathname.replace(/\/+$/,'')
 if(hostIs(host,'linkedin.com')){
  const id=route.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)(?:\/apply)?$/i)?.[1]||lower.get('currentjobid')
  if(id&&/^\d+$/.test(id))return 'linkedin:'+id
 }
 if(/^(.+\.)?indeed\.[a-z]{2,4}(\.[a-z]{2})?$/.test(host)){
  const id=lower.get('jk')||lower.get('vjk')
  if(id)return 'indeed:'+id
 }
 if(hostIs(host,'greenhouse.io')){
  const id=route.match(/\/jobs\/(\d+)(?:\/apply)?$/i)?.[1]||lower.get('gh_jid')||lower.get('token')
  if(id)return 'greenhouse:'+id
 }
 if(hostIs(host,'jobs.apple.com')){
  const id=route.match(/\/details\/(\d[^/]*)/i)?.[1]
  if(id)return 'apple:'+id
 }
 if(hostIs(host,'jobs.lever.co')||hostIs(host,'jobs.eu.lever.co')||hostIs(host,'jobs.ashbyhq.com')){
  if(path.length>=2)return host+'/'+path.slice(0,2).join('/')
 }
 if(hostIs(host,'myworkdayjobs.com')||hostIs(host,'myworkdaysite.com')){
  const {org,id}=workdayDetails(host,path)
  if(org&&id&&path.includes('job'))return 'workday:'+org.toLowerCase()+':'+id.toLowerCase()
 }
 if(host==='apply.workable.com'&&path[1]==='j'&&path[2])return 'workable:'+(path[0] || '').toLowerCase()+':'+path[2]
 if(host==='jobs.smartrecruiters.com'){
  const id=path[1]?.match(/^(\d+)(?:-|$)/)?.[1]
  if(id)return 'smartrecruiters:'+(path[0] || '').toLowerCase()+':'+id
 }
 if(hostIs(host,'amazon.jobs')){
  const id=route.match(/\/jobs\/(\d+)(?:\/|$)/i)?.[1]
  if(id)return 'amazon:'+id
 }
 const clean=new URLSearchParams()
 for(const [key,value]of u.searchParams)if(!/^(?:utm_.+|gclid|fbclid|trk|trackingId|refId|gh_src|trkInfo|li_fat_id|mc_cid|mc_eid|lever-source|sourceTrackingId)$/i.test(key))clean.append(key,value)
 clean.sort()
 // Keep fragment-based application IDs and functional query parameters.
 const hash=/^#(?:\/|!|.*(?:job|position|posting)|.*\d)/i.test(u.hash)?u.hash:''
 return host+(u.port?':'+u.port:'')+route+(clean.size?'?'+clean:'')+hash
}
function cleanLabel(s: string){
 return String(s||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,120)
}
function asWords(s: string | null | undefined){
 let decoded
 try{decoded=decodeURIComponent(s||'')}catch{decoded=s||''}
 return cleanLabel(decoded).replace(/\.(?:htm|html|aspx|php)$/i,'').split(/[\s_+/-]+/).filter(Boolean).map((word,i)=>{
  const keep: Record<string, string>={ios:'iOS',macos:'macOS',api:'API',usa:'USA',qa:'QA',ui:'UI',ux:'UX',ai:'AI',it:'IT',hr:'HR',ii:'II',iii:'III',iv:'IV',sr:'Senior',jr:'Junior',sre:'SRE',sql:'SQL',devops:'DevOps',aws:'AWS',ml:'ML',openai:'OpenAI',linkedin:'LinkedIn',ibm:'IBM',ebay:'eBay',github:'GitHub'}
  return keep[word.toLowerCase()]||(i&&/^(for|in|at|and|of|to)$/i.test(word)?word.toLowerCase():word.charAt(0).toUpperCase()+word.slice(1))
 }).join(' ')
}
function usableSlug(s: string | undefined | null){
 return !!s&&s.length<=120&&/[a-z]{2,}/i.test(s)&&!(/^(?:[a-f\d]{8,}|[a-f\d]{8}[-_][a-f\d-]{16,}|[a-z]{0,4}[_-]?\d{3,}|[a-z\d]{20,}|[a-z]{2}[-_][a-z]{2}|jobs?|listing|positions?|careers?|apply|application|view|details?|opportunities|search|recruitment|apply-now|job[-_]?details?|job[-_]?posting|requisitions?|posting|index|vacancy|viewjob|job[-_]app|openings?)$/i.test(s))
}
function postingInfo(link: string,anchor=''){
 const u=postingURL(link)
 if(!u)return null
 const host=simpleHost(u),q=u.searchParams
 const path=postingPath(u)
 let company=q.get('companyName')||q.get('company')||q.get('employer')||''
 let title=q.get('jobTitle')||q.get('job_title')||q.get('title')||''
 let id=q.get('jk')||q.get('vjk')||q.get('jobId')||q.get('gh_jid')||q.get('currentJobId')||''
 let source=host,slug=path.at(-1)||''
 if(hostIs(host,'linkedin.com')){
  source='LinkedIn'
  id=slug.match(/(\d{5,})$/)?.[1]||id
  const text=slug.replace(/-?\d{5,}$/,'')
  const bits=text.split(/-at-/i)
  if(bits.length>1)company=company||asWords(bits.pop())
  slug=bits.join('-at-')
 }else if(/^(.+\.)?indeed\.[a-z]{2,4}(\.[a-z]{2})?$/.test(host)){
  source='Indeed';slug=''
 }else if(hostIs(host,'greenhouse.io')||hostIs(host,'lever.co')||hostIs(host,'ashbyhq.com')){
  source=hostIs(host,'greenhouse.io')?'Greenhouse':hostIs(host,'lever.co')?'Lever':'Ashby'
  const org=path[0]==='embed'?q.get('for'):path[0]
  if(usableSlug(org))company=company||asWords(org)
  // Only Greenhouse embed links use a numeric token as a public job ID.
  const token=q.get('token')||''
  if(source==='Greenhouse'&&path[0]==='embed'&&/^\d+$/.test(token))id=id||token
  id=id||path.at(-1)||''
  slug=''
 }else if(hostIs(host,'myworkdayjobs.com')||hostIs(host,'myworkdaysite.com')){
  source='Workday'
  const details=workdayDetails(host,path)
  if(usableSlug(details.org))company=company||asWords(details.org)
  id=details.id||id;slug=details.slug
 }else if(host==='apply.workable.com'&&path[1]==='j'){
  source='Workable';company=company||asWords(path[0]);id=path[2]||id;slug=''
 }else if(hostIs(host,'smartrecruiters.com')){
  source='SmartRecruiters';company=company||asWords(path[0]);slug=slug.replace(/^\d+-/,'')
 }else if(hostIs(host,'amazon.jobs')){
  source='Amazon Jobs';company=company||'Amazon'
 }else if(hostIs(host,'apple.com')){
  company=company||'Apple';id=id||path.find(p=>/^\d{6,}/.test(p))||''
 }else if(/^(?:jobs|careers|careersite|join|work)\./.test(host)){
  const segment=host.split('.')[1] || ''
  if(!/^(?:icims|workable|jobvite|bamboohr|ultipro|jobscore|recruitee|dayforce|oraclecloud|adp|rippling|taleo|paylocity|successfactors)$/.test(segment))company=company||asWords(segment)
 }
 let caption=cleanLabel(anchor).replace(/\s*[|–—]\s*(?:LinkedIn|Indeed|Greenhouse|Glassdoor|Careers|View job).*$/i,'').replace(/^job application for /i,'')
 // Some boards label a dragged link "Employer - Role". Only reverse the
 // order when the URL identifies the employer independently.
 if(company){
  const comparable=(s='')=>s.toLowerCase().replace(/[\s_-]+/g,'')
  const parts=caption.split(/\s+[-|–—]\s+/)
  if(parts.length>1&&comparable(parts[0])===comparable(company))caption=parts.slice(1).join(' - ')
  else if(parts.length>1&&comparable(parts.at(-1))===comparable(company))caption=parts.slice(0,-1).join(' - ')
 }
 if(caption&&!/^([a-z][a-z0-9+.-]*:|www\.|view (job|posting)|job (details|posting)|apply|read more|click here|link|save job|learn more|careers)/i.test(caption)&&!caption.includes(host)&&!postingURL(caption)){
  const parts=caption.split(/\s+(?:at|@|\||–|—)\s+/i)
  if(parts[0]&&parts[0].length>2&&parts[0].length<=95)title=title||parts[0]
  if(parts[1]&&parts[1].length<=50)company=company||parts[1]
 }
 id=id||path.findLast(t=>/^(?:\d{4,}|[a-z]{1,4}\d{4,})$/i.test(t))||''
 slug=slug.replace(/\.(?:aspx?|html?|php)$/i,'').replace(/^\d{4,}-/,'').replace(/[-_](?:[a-z]{0,3}-?)?\d{5,}$/i,'')
 if(!title&&usableSlug(slug))title=asWords(slug)
 if(!title&&/^\d+$/.test(path.at(-1)||'')&&path.length>2&&/[-_]/.test(path.at(-2) || '')&&usableSlug(path.at(-2)))title=asWords(path.at(-2))
 const safeId=id.replace(/[^a-z0-9]/gi,'').slice(0,10)
 const fallback='Job posting'+(safeId?' · '+safeId:'')
 return {url:u.href,source,title:cleanLabel(title)||fallback,company:cleanLabel(company),placeholder:!title}
}
function transferLink(transfer: Pick<DataTransfer, 'getData'> | null){
 const get=(t: string)=>{try{return transfer?.getData(t)||''}catch{return ''}}
 const plain=get('text/plain').trim(),list=get('text/uri-list').split(/\r?\n/).filter(l=>l&&!l.startsWith('#'))
 const [moz,mozText]=get('text/x-moz-url').split('\n')
 const html=get('text/html').slice(0,30000)
 const anchor=html.match(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
 const url=linkFromText(list[0])||linkFromText(plain)||linkFromText(moz)||postingURL(anchor?.[1]?.replace(/&amp;/g,'&'))?.href||''
 const decode=(t: string)=>t.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&#39;/g,"'").trim()
 const label=mozText||decode(anchor?.[2]||'')||plain.split('\n').find(l=>l.trim()&&!l.includes('://')&&l.length<100&&!postingURL(l))||''
 return {url,label}
}
export {simpleHost,postingURL,postingKey,postingInfo,linkFromText,transferLink}
