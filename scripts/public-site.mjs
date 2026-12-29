import {resources} from '../src/guides/content.mjs'

// Use the same preferred URL for both editions. Keep links inside the app
// relative so GitHub Pages and existing guest workspaces stay on their origin.
export const account = new URL('https://resumematch-app.pages.dev/')
export const github = new URL('https://shawn0779.github.io/ResumeMatch/')

// This is a public Search Console ownership marker for the production account
// edition. Keep it out of the guest site, portable file and other projects.
export const productionProject = 'resumematch-fd2c5'
export function accountPage(html, projectId) {
  if (projectId !== productionProject || account.hostname !== 'resumematch-app.pages.dev') return html
  const tag = '<meta name="google-site-verification" content="beZH2ALPHKPMwXoXDuV_UKyiOHYu7addVmusWCsBwiI" />'
  if (!html.includes('</head>') || html.includes('google-site-verification')) {
    throw Error('Expected one unverified homepage before adding the Search Console tag.')
  }
  return html.replace('</head>', tag + '\n</head>')
}

export function metadata(markup) {
  const title = markup.match(/<title>([^<]+)<\/title>/)[1]
  const description = markup.match(/<meta name="description" content="([^"]+)"/)[1]
  const image = new URL('match-preview.png', account)
  const app = {
    '@context': 'https://schema.org', '@type': 'WebApplication',
    name: 'ResumeMatch', url: account.href, image: image.href, description,
    applicationCategory: 'BusinessApplication', operatingSystem: 'Any',
    inLanguage: 'en', isAccessibleForFree: true,
    offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'},
    featureList: ['Resume scanner', 'Job description comparison', 'Resume builder',
      'Cover letter editor', 'Interview practice', 'Job application tracker']
  }
  return `<link rel="canonical" href="${account}">
<link rel="manifest" href="./manifest.webmanifest">
<link rel="apple-touch-icon" href="./icon-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ResumeMatch">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${account}">
<meta property="og:image" content="${image}">
<meta property="og:image:alt" content="Product Designer sample match, 71 out of 100 with 8 of 12 skills found">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<script type="application/ld+json" id="app-info">${JSON.stringify(app)}</script>`
}

// Only static editorial pages and the empty app have public URLs.
export const sections = resources.map(page=>page.slug+'/')
export const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['',...sections].map(path=>'  <url><loc>'+new URL(path,account)+'</loc></url>').join('\n')}
</urlset>
`
export const robots = `User-agent: *
Allow: /
Sitemap: ${new URL('sitemap.xml', account)}
`
