# ResumeMatch — Privacy-First Resume Matcher & Job Tracker

A free, browser-based resume scanner and application workspace that compares your resume against job descriptions locally on your device, helps you rewrite drafts and practice interviews, and tracks your job search — with optional cloud sync on the primary hosted deployment.

## Live Demo

- **Primary (Cloudflare Pages):** [https://resumematch-app.pages.dev/](https://resumematch-app.pages.dev/) (Google or email sign-in with synced jobs, versions, and drafts)
- **Mirror (GitHub Pages):** [https://shawn0779.github.io/ResumeMatch/](https://shawn0779.github.io/ResumeMatch/) (guest mode & encrypted device profiles — no Firebase/Google API keys are published in this repository)

> This repository publishes **only** the static website files (`index.html`, `_headers`, and `README.md`). No Google/Firebase API keys (`firebase.web.json`), developer source code, or private Worker builds are included here.

---

## 🆕 Highlights

### 🎉 Match Studio
- **One workspace** — scan a resume, check a job match and edit application documents in the same tab. Return from Job tracker or Versions to the tool you left open.
- **Free forever** — guests get full access to resume scanning, recommendations, rewriting, letters, interview practice, job tracking, saved versions, and exports with no sign-up required.
- **On-device parsing** — reads text-based PDF, DOCX, and TXT resumes up to 50 MB directly in your browser (processes up to 25 PDF pages and 40,000 resume characters locally).
- **Try a sample scan** — preview a complete report right away using fictional application materials.
- **Optional account sync** — use encrypted device profiles offline on GitHub Pages, or sign in with Google/verified email on [Cloudflare Pages](https://resumematch-app.pages.dev/) to sync saved jobs, versions, and drafts across devices.

### Enhanced Job Tracking & Appearance
- **Drag-and-drop job links** — drop a job URL onto the Job tracker tab or paste it inside the tracker to save immediately without fetching the external posting page.
- **Adaptive appearance** — switch between Light (sun), Dark (moon), or System default; your choice is remembered locally and print output stays black on white.

---

## 🚀 Features

### Resume Scanner & Matching
- Upload text-based **PDF, DOCX, or TXT** files (up to 50 MB) or paste plain text.
- Inspect extracted text before running a comparison (image-only PDFs require external OCR; legacy binary `.doc` files are unsupported).
- Transparent **local English matching engine** using inverse-frequency word vectors, class centroids, related phrases, literal skill names, and experience lines — no paid API or external call for standard scans.
- **Estimated ATS Score rubric:**
  - *Resume-only scan:* up to **35 pts** structure, **40 pts** distinct work examples/action verbs/results, and **25 pts** clarity.
  - *With a job posting:* **70%** job match + **30%** resume checks.
  - Treat the score as a text-based guide, never an employer's ranking or interview prediction.

### Resume review and writing tools
- Review optional suggestions grouped under **Add**, **Remove**, and **Improve**.
- Jump directly to suggested edits with **Show in draft** and re-evaluate automatically or with **Rescan draft**.
- **Compare** to highlight revised lines and review any new numbers before keeping edits; use **Undo change** to revert.
- **Polish draft** applies local wording and spacing edits; optional **AI polish** uses a compatible on-device language model when available.
- Draft cover letters and practice answers using evidence ranked by the local matcher, with editable templates.

### Interview Prep
- **Interview prep → Practice** pairs your answer with a job requirement and, when available, a related resume line.
- Local similarity cues suggest ways to clarify your contribution and measurable results.
- Save strong answers into your draft when you want them kept inside a version snapshot.

### Job Tracker, Versions & Export
- Save job links with automatic stage (`Saved`) and date defaults; repeated links preserve your notes and stage.
- Role and employer suggestions come locally from the URL or dropped title — posting pages are never fetched.
- Save version snapshots capturing resume text, job description, role details, and drafts separately.
- Filter tracked jobs by stage, attach saved versions, add interview/follow-up notes, and export editable **DOCX** files or print to **PDF**.
- Export saved workspace records as JSON or clear the workspace anytime under **Security & data**.

---

## 🛠️ Technology Stack

### Frontend & Local Engine
- **HTML, CSS & Vanilla JavaScript** bundled into a single self-contained `index.html`
- **Mozilla PDF.js 5.6.205** (embedded) for client-side PDF text extraction
- **Lucide 1.8.0** (embedded) for icons — no third-party font loader or tracking
- **Web Workers** (with synchronous fallback) so scans stay responsive and cancel cleanly when inputs change
- **Web Crypto API & IndexedDB** for encrypted device profiles (`PBKDF2-HMAC-SHA256`, 600,000 iterations, random 16-byte salt, `AES-GCM` with fresh 12-byte IV per write)

### Hosting & Optional Sync
- **GitHub Pages** (this repository — runs in local guest & encrypted device-profile mode with zero API keys)
- **Cloudflare Pages** (primary deployment at [resumematch-app.pages.dev](https://resumematch-app.pages.dev/) with response headers from `_headers` and optional Firebase Authentication & Cloud Firestore sync configured separately outside this repo)

---

## 🔧 Running Locally

### Option 1: Open directly in your browser
1. Download or clone this repository.
2. Open `index.html` in a modern desktop browser.
3. Click **Try a sample scan** or upload a resume to start immediately.

> **Note:** Opening `index.html` via `file://` uses offline local/device-profile mode. Guest and device saves are scoped to the exact file path or origin.

### Option 2: Serve over a local HTTP server
```bash
git clone https://github.com/Shawn0779/ResumeMatch.git
cd ResumeMatch

# Using Python 3
python3 -m http.server 4173

# Or using Node.js
npx serve -l 4173 .
```
Then visit `http://127.0.0.1:4173/`.

---

## 🎯 Usage Guide

1. **Upload or paste your resume** (PDF, DOCX, TXT, or plain text) and verify the extracted text.
2. **Scan in Match Studio.** Choose **Scan resume** for a review, or paste a job description and choose **Analyze match** for a targeted report. You can add a posting later.
3. **Review the report.** Check the evidence for each job requirement. Use **Edit inputs** to change the posting or **Back to Match Studio** to cancel your changes.
4. **Edit and write.** Choose **Resume review** to improve the draft. The **Match report** reflects your edits. **Cover letter**, **Interview prep** and **Action plan** use your updated resume for new documents. Use **Refresh draft** to update an existing document.
5. **Track & save:** drop or paste job links in **Job tracker**, save version snapshots, export to **DOCX**, or print to **PDF**.
6. **Optional — Sign in:** choose **Sign in** to create an encrypted device profile on GitHub Pages/local origins, or sign in with Google/verified email on [Cloudflare Pages](https://resumematch-app.pages.dev/) for cross-device sync.

---

## 🔐 Privacy & Security

- **No tracking, analytics, or ads.**
- **Original files stay on your device:** raw PDF and DOCX files are never uploaded or synced.
- **Security headers:** `_headers` configures `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cache-Control: no-cache`, and a restrictive `Content-Security-Policy` for hosts that support it (such as Cloudflare Pages).
- **Local storage caveat:** guest saves are unencrypted and browser-specific; device profiles encrypt records locally but cannot recover a forgotten device password. Export backups from **Security & data** before clearing browser data.

---

## 🚢 Deployment

### GitHub Pages (Static Mirror — No API Keys)
- In repository **Settings → Pages**, deploy from branch `main`, folder `/ (root)`.
- Runs completely locally in guest and encrypted device-profile mode without needing any Firebase/Google API keys.
- Note that `_headers` is ignored by GitHub Pages.

### Cloudflare Pages (Primary — Optional Online Sync)
- Deploy `index.html` and `_headers` alongside your own separately configured `firebase.web.json` (kept out of this public repo) via Cloudflare Pages direct upload.

---

## 📄 File Structure

```text
ResumeMatch/
├── index.html   # Self-contained ResumeMatch web app (HTML, CSS, JS, PDF.js, Lucide)
├── _headers     # Security and cache headers for Cloudflare Pages
└── README.md    # Project overview and usage guide
```

---

## 🤝 Contributing

Found a bug or have an idea to improve ResumeMatch? Feel free to open an issue in this repository with steps to reproduce or details about the suggested improvement.

---

## 📞 Support & Credits

- **Issues & feedback:** Open a GitHub issue in [Shawn0779/ResumeMatch](https://github.com/Shawn0779/ResumeMatch/issues).
- **Embedded libraries:** Mozilla **PDF.js 5.6.205** and **Lucide 1.8.0** (full notices available inside the app under **Help → Credits**).
- **Author:** Shawn Takhirov — [GitHub](https://github.com/Shawn0779) · [LinkedIn](https://www.linkedin.com/in/shawntakhirov/) · [Instagram](https://www.instagram.com/shawnsh00ter/)

Built to stay free, fast, and private in the browser.
