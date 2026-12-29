import {guides, profile, about, resources} from './content.mjs'
const escape = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const issueURL = 'https://github.com/Shawn0779/ResumeMatch/issues/new'
const open = (action, label)=>`<a class="primary" href="../#${action}">${label} <span aria-hidden="true">→</span></a>`

function article(guide, icon) {
  return `<section class="lead">
    <div><div class="category">${icon(guide.icon)} Application guides</div>
    <h1>${guide.name}</h1><p>${guide.intro}</p>
    <div class="row">${open(guide.action,guide.cta)}${guide.action==='scan'?'<a href="../#sample">See a sample</a>':'<a href="../#scan">Scan my resume</a>'}</div></div>
    <aside class="paper"><div class="caption">${icon('file-text')} ${guide.example}</div>
    <h2>Before</h2><p>${guide.before}</p>
    <h2 class="improved">${icon('circle-check')} After</h2><p>${guide.after}</p>
    <small>${guide.why}</small></aside>
  </section>
  <section class="steps"><h2>${guide.heading || 'How to get started'}</h2><ol>
    ${guide.steps.map(([title,copy])=>`<li><h3>${title}</h3><p>${copy}</p></li>`).join('')}
  </ol>
  <details><summary>${guide.question}</summary><p>${guide.answer}</p></details></section>`
}

function project() {
  return `<section class="intro"><h1>${about.name}</h1><p>${about.intro}</p>${open('sample','Take a sample tour')}</section>
  <section class="info">
  <h2>Start with a sample</h2><p>Open the fictional Product Designer report. Check a required skill, select Show in draft and edit a line. Compare the revised score in Live changes. You can explore without signing up.</p>
  <h2>What’s new</h2><p>Use Match Lab to compare up to five jobs or resumes, review skill matches and see which changes could matter most. Open Dashboard to draft a follow-up, compare two offers or export follow-up dates to your calendar.</p>
  <h2 id="privacy">Privacy</h2><p>The public scanner reads your files in the browser. Guest versions and jobs stay in browser storage. Signing in with an online account lets you sync saved work through Firebase. The profile editor does not save entries or connect to LinkedIn.</p>
  <p>Exported files and calendar entries are outside ResumeMatch. Keep them private. For more information, open Privacy in Match Studio.</p>
  <h2>Using ResumeMatch</h2><p>Use material you have permission to share. Treat scores and drafts as editing suggestions. Check every detail before applying. ResumeMatch is independent of employers and LinkedIn.</p>
  <h2 id="feedback">Help improve ResumeMatch</h2><p>Which step helped you? Did a score or example seem wrong? Where did you get stuck? Would you use it again?</p>
  <p>Feedback opens a public GitHub issue. Use fictional examples. Leave out resumes, names, emails, job links and screenshots of personal information. You can review the issue before you submit it.</p>
  <div class="row"><a class="primary" href="${issueURL}?template=feedback.md">Give feedback</a><a href="${issueURL}?template=bug.md">Report a bug</a></div></section>`
}

function editor(){
  return `<section class="intro"><h1>${profile.name}</h1><p>${profile.intro}</p></section>
  <noscript>Enable JavaScript to preview your profile. Nothing is sent to LinkedIn.</noscript>
  <div class="editor"><section><h2>Your details</h2>
  <p>Enter facts you can support. Entries stay on this page. Copy the draft before closing it.</p>
  <button id="example" type="button">Try an example</button>
  <label>Current role or field<input id="role" maxlength="95" placeholder="Computer science student"></label>
  <label>Skills you use<input id="skills" maxlength="160" placeholder="Python, SQL, data visualization"></label>
  <label>About you<textarea id="bio" maxlength="1350" rows="3" placeholder="I build tools that help campus teams use their data."></textarea></label>
  <label>Experience or project<textarea id="work" maxlength="1250" rows="4" placeholder="Built a dashboard to flag duplicate course enrollments."></textarea></label>
  <label>Result or lesson<input id="result" maxlength="350" placeholder="Cut weekly review time from two hours to one."></label>
  <label>Skills the role calls for (optional)<input id="target" maxlength="280" placeholder="SQL, Python, Tableau"></label>
  <small>Separate skills with commas. These only guide your review.</small>
  </section><section class="paper"><div class="caption">Profile preview</div>
  <div id="draft">${['Headline','About','Experience'].map((name,i)=>`<h2>${name}</h2><p id="preview${i}"></p>`).join('')}</div>
  <div class="row"><button class="primary" id="copy" type="button" disabled>Copy profile</button><span role="status"></span></div>
  <h2>Review tips</h2><ul id="tips"></ul></section></div>`
}

export function render(page,base,theme,icons,editorJS,glass) {
  const icon = name=>`<svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`
  const url = new URL(page.slug+'/',base).href
  const title = page.name+' | ResumeMatch'
  const info = {'@context':'https://schema.org','@type':page===about?'AboutPage':page===profile?'WebPage':'Article',
    name:page.name,headline:page.name,description:page.intro,url,inLanguage:'en',isAccessibleForFree:true,
    isPartOf:{'@type':'WebSite',name:'ResumeMatch',url:base.href}}
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${title}</title>
<meta name="description" content="${escape(page.intro)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="../icon-192.png">
<meta property="og:site_name" content="ResumeMatch">
<meta property="og:type" content="${guides.includes(page)?'article':'website'}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${escape(page.intro)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${new URL('match-preview.png',base)}">
<meta property="og:image:alt" content="ResumeMatch sample report for a Product Designer role, 71 out of 100">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(info).replaceAll('<','\\u003c')}</script>
<script>${theme}</script>
<link rel="stylesheet" href="../guides.css">
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header><a class="brand" href="../"><img alt="" width="34" height="34" src="../icon-192.png">ResumeMatch</a>
<a href="#guides">Guides ${icon('chevron-down')}</a></header>
<main id="main">${page===about?project():page===profile?editor():article(page,icon)}
<nav id="guides" aria-labelledby="more"><h2 id="more">Explore more</h2>
<div>${resources.filter(p=>p!==page&&p!==about).map(p=>`<a href="../${p.slug}/">${icon(p.icon)}${p.name}${icon('chevron-right')}</a>`).join('')}</div></nav>
</main><footer><a href="../">Match Studio</a><a href="../about/">About</a><a href="../about/#privacy">Privacy</a><a href="../about/#feedback">Feedback</a></footer>
${glass}
${page===profile?'<script>'+editorJS+'</script>':''}</body></html>
`
}
