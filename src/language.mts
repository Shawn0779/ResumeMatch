import claimPatterns from './claim-patterns.json' with {type:'json'}
import topics from './topics.json' with {type:'json'}
/* ResumeMatch local engine. English phrase examples train a small nearest-centroid
   text classifier. The same projections support ranking and constrained editing. */
const toolsList = `JavaScript|JS|ECMAScript;TypeScript|TS;React|React.js|ReactJS;React Native;Node.js|nodejs|node js;Vue|Vue.js|VueJS;Angular;Next.js|nextjs;Svelte;HTML|HTML5;CSS|CSS3;Sass|SCSS;Tailwind CSS|Tailwind;Bootstrap;Redux;Vite;Webpack;C++;C#;C|C programming;Java;Python;Ruby;Rust;Go|Golang;PHP;Swift;SwiftUI;Kotlin;Objective-C;R|R programming;Bash;Linux;Unix;macOS;Windows;iOS;Android;Xcode;Django;Flask;FastAPI;Spring Boot;.NET|dotnet;Express.js|ExpressJS;GraphQL;REST APIs|RESTful|REST;OAuth;Postman;Git;GitHub;GitLab;Jenkins;CI/CD|continuous integration|continuous deployment;AWS|Amazon Web Services;Azure|Microsoft Azure;GCP|Google Cloud|Google Cloud Platform;Docker;Kubernetes|k8s;Terraform;DevOps;SQL;MySQL;PostgreSQL|Postgres;MongoDB;Redis;NoSQL;SQLite;Supabase;Snowflake;BigQuery;Spark|Apache Spark;Airflow;ETL;dbt;NumPy;pandas;scikit-learn;TensorFlow;PyTorch;Excel|Microsoft Excel;Power BI|PowerBI;Tableau;Looker;Google Analytics|GA4;A/B testing|split testing;Statistics|statistical analysis;Jira;Confluence;Asana;Notion;Scrum;Agile;Kanban;Waterfall;PMP;Figma;Sketch;Adobe XD;Illustrator;Photoshop;InDesign;Canva;Adobe Creative Suite|Adobe Creative Cloud;AutoCAD;SolidWorks;MATLAB;CAD;Salesforce;Zendesk;ServiceNow;CRM;HubSpot;POS;SAP;ERP;QuickBooks;Bookkeeping;Payroll;Google Workspace;Microsoft Office|MS Office|Office 365|Microsoft 365;PowerPoint;Outlook;Slack;SEO|search engine optimization;SEM;Google Ads;Social media;Email marketing;Social media management;Product design|Product designer;SaaS;B2B;B2C;E-commerce|ecommerce;Cybersecurity;Network administration;Networking;TCP/IP;Active Directory;ITIL;CompTIA;Unit testing|unit tests;Jest;Playwright;Cypress;Selenium;WCAG;UX writing;Spanish;English;Mandarin;French;Bilingual;GDPR;HIPAA;CPR;BLS;EMR;EHR;RN;CNA;Scheduling;Logistics;Procurement;Data entry;Data structures;Algorithms;Object-oriented programming|OOP;Bachelor’s degree|Bachelor|Bachelors|B.S.|B.A.|BS degree|BA degree;Master’s degree|Master|Masters|M.S.|MBA;Computer science;Engineering degree;Business administration;Negotiation;Adaptability;Team building;Public speaking;Strategic planning;Social listening;Adobe Premiere Pro|Premiere Pro;Video editing;Motion graphics;Shopify;WordPress;Google Sheets;SQLite;Datadog;Splunk;Vercel;Express;Firebase;Fastify;Next.js;Dart;Flutter;Go-to-market|GTM;Client management;Customer success;Account management;Risk management;Data cleaning|data cleansing;Data pipelines;Digital strategy;Branding`
const stop=new Set('a am an and are as at all about also any apply applicant applicants able ability across after bachelor be being best by bring build but can candidate candidates closely com company degree duties do does each either experience experienced excellent fast for from full get good great had has have help he high highly how i if in including into is it its job join key least like looking make more must my necessary need needs new of on or our other out own part people plus position preferred proven provide qualifications related relevant require required requirements responsibilities role s seeking set should skills skill solid some someone strong successful such support take team teams than that the their them they this through time to up use using utilize used very want was we well who will with within work working works would year years your you based opportunity over nice may able might ll responsibilities familiarity knowledge understanding proficiency proficient demonstrated expertise ideal deliver ensure create manage ability comfortable responsible us day one two three four five'.split(' '))
const norm=(s:string)=>String(s).normalize('NFKC').replace(/[\u2010-\u2015_-]/g,' ').replace(/[“”]/g,'"').replace(/['’]s\b/gi,'').replace(/\s+/g,' ').trim().toLowerCase()
function stem(s:string){return s.length<5?s:s.replace(/ies$/,'y').replace(/(ing|eds?|es|s)$/,'').replace(/(.)\1$/,'$1')}
function terms(s:string){return (norm(s).match(/[a-z0-9][a-z0-9+#.]*/g)||[]).map(w=>w.replace(/\.$/,'')).filter(w=>w.length>=2&&!stop.has(w)&&!/^(\d+|www|http|https)$/.test(w))}
const escapeRE=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const canon=(s:string)=>norm(s).replace(/[.,;:()\/!?|·•●▪\n]+/g,' ').replace(/\s+/g,' ').trim()
const definitions=new Map<string,string[]>()
for (const pair of toolsList.split(';')){const phrases=pair.split('|');const [name]=phrases;if(name)definitions.set(name,phrases)}
for(const [key,examples] of Object.entries(topics))definitions.set(key,[key,...examples])
const skills=Array.from(definitions,([label,phrases])=>{
 const tokens=Array.from(new Set(phrases.map(canon))).filter(Boolean).sort((a,b)=>b.length-a.length)
 const regex=new RegExp('(?:^| )('+tokens.map(escapeRE).join('|')+')(?: |$)')
 return {label,regex,tokens,topic:label in topics}
})
const skillTerms=[...new Set(skills.flatMap(s=>s.tokens))]
const shortSkills=new Set(skillTerms.filter(t=>t.length<=4))
// Keep denials scoped to a claim. A comma inside a list does not turn
// the next skill into evidence. Both matchers use the same clause boundaries.
const denial = new RegExp(claimPatterns.denial, 'i')
const waiver = new RegExp(claimPatterns.waiver, 'i')
const boundary = new RegExp(claimPatterns.boundary, 'i')
const trailingAuxiliary = new RegExp(claimPatterns.trailingAuxiliary, 'i')

function supportedText(text: string): string {
  if (!denial.test(text)) return text
  const supported: string[] = []
  for (const part of text.split(boundary)) {
    const clause = part.trim()
    if (!clause || waiver.test(clause)) continue
    const index = clause.search(denial)
    const positive = index < 0 ? clause : clause.slice(0, index).trim()
      .replace(trailingAuxiliary, '').trim()
    if (positive) supported.push(positive)
  }
  return supported.join('. ')
}

function found(text:string){return matchSkills(supportedText(text))}
function matchSkills(text:string){const t=canon(text);const found=skills.map(it=>{
 if(['C','R','RN'].includes(it.label)&&!new RegExp('(?:^|[^a-zA-Z0-9+#])'+it.label+'(?![a-zA-Z0-9+#])').test(text))return null
 if(it.label==='Go'&&!/\bGo\b/.test(text)&&!/\bgolang\b/i.test(text))return null
 let match=t.match(it.regex)
 if(it.label==='Testing'&&match?.[1]==='testing')match=t.replace(/(?:usability|a b|unit) testing/g,' ').match(it.regex)
 if(!match?.[1] || match.index===undefined)return null
 if(it.label==='Master’s degree'&&match[1]==='master'&&!/\bmaster(?:['’]s\b|\s+(?:of|degree)\b)|\bmasters\b|\bm\.s\.|\bmba\b/i.test(text))return null
 return {...it,match:match[1],index:match.index}
}).filter(item=>item!==null)
return found.filter(s=>!found.some(other=>s!==other&&other.match.length>s.match.length&&other.index<=s.index&&other.index+other.match.length>=s.index+s.match.length)).sort((a,b)=>a.index-b.index)}
type Vector = Map<string,number>
function vec(items:string[]){const v:Vector=new Map; for(const w of items)v.set(w,(v.get(w)||0)+1);return v}
function unit(v:Vector){const mag=Math.hypot(...v.values())||1;for(const [w,x]of v)v.set(w,x/mag);return v}
function sim(a:Vector,b:Vector){let n=0;for (const [w,x]of a)n+=x*(b.get(w)||0);return Math.min(1,n)}
// Learn IDF and class prototypes from concise examples. Phrase vectors capture
// language such as "mentored" and "coaching" in a shared concept dimension.
const corpus=Object.entries(topics).map(([k,v])=>[k,v.map(t=>terms(t).map(stem))] as const)
const df=new Map<string,number>()
for (const [,samples]of corpus)for(const word of new Set(samples.flat()))df.set(word,(df.get(word)||0)+1)
function vector(words:string[]){
 const v=vec(words)
 for(const [w,n]of v)v.set(w,(1+Math.log(n))*Math.log(1+corpus.length/(df.get(w)||1)))
 return unit(v)
}
const classes=corpus.map(([k,docs])=>[k,vector(docs.flat())] as const)
function embed(s:string){
 const supported=supportedText(s)
 const words=vector(terms(supported).map(stem)), features=new Map(words)
 for(const [name,center]of classes){
  const confidence=sim(center,words)
  if(confidence>.06)features.set('@'+name,confidence*1.8)
 }
 const skills=matchSkills(supported)
 for (const k of skills) features.set('@'+k.label,k.topic?1.4:1.8)
 const action = strong.test(supported.replace(/^(?:I|we)\s+/i, ''))
 return {s,skills,features:unit(features),evidenceRank:action ? (hasMetric(supported) ? 2 : 1) : 0}
}
const metric = new RegExp(claimPatterns.metric, 'i')
const hasMetric=(s:string)=>metric.test(s.replace(/\b(?:19|20)\d\d\b/g,''))
const bullet=(s:string)=>s.replace(/^\s*(?:[-–—•●∙▪◦*]|\d+[.)])\s*/,'').trim()
const sections=/^(?:work |relevant |professional |employment |technical |core )?(?:skills|history|qualifications|experience|summary|education|projects|profile|certifications|achievements|interests|languages|competencies|employment|training|objective|expertise)[: ]*$/i
const lines=(s:string)=>s.replace(/\r/g,'').split(/[\n•●▪]+/).map(bullet).filter(Boolean)
const snippets=(s:string)=>lines(s).flatMap(t=>t.split(/(?<=[.!?;])\s+(?=[A-Z0-9])/)).flatMap(t=>t.match(/.{1,420}(?:\s+|$)|.{420}/g)||[]).map(t=>t.trim()).filter(t=>(t.length>4||shortSkills.has(canon(t)))&&!sections.test(t))
const hasContact=(t:string)=>/@|(?:\d[\s\-().]*){8,}|https?:|www\./i.test(t)
const strong = new RegExp(claimPatterns.action, 'i')
function workLines(t:string){
 const clean=snippets(t).filter(s=>supportedText(s).length>0&&!hasContact(s)&&s.length>19&&!/^(?:skills|education|certifications|tools|languages|technologies|expertise):/i.test(s)&&!/\b(?:19|20)\d\d\s*[–—-]\s*(?:present|\d)/i.test(s))
 const key=clean.filter(s=>strong.test(s)||/\b(?:[a-z]+ed|built|led|grew|wrote|sold)\b/i.test(s)&&!/\w+, \w+, \w+,/.test(s))
 return (key.length?key:clean.filter(s=>terms(s).length>=5&&!s.includes('|'))).slice(0,100)
}

export {
  bullet, embed, found, hasContact, hasMetric, lines, matchSkills, sections, sim,
  snippets, stem, strong, supportedText, terms, vec, workLines
}
