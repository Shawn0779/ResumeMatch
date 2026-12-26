<h1 align="center">
  <a href="https://shawn0779.github.io/ResumeMatch/">
    <picture>
      <source media="(max-width: 680px)" srcset="./.github/resumematch-mobile.svg">
      <img src="./.github/resumematch.svg" width="100%" alt="ResumeMatch — Resume analysis and job tracking">
    </picture>
  </a>
</h1>

<p align="center">
  <strong><a href="https://shawn0779.github.io/ResumeMatch/">Open Match Studio</a></strong>
  · <a href="https://resumematch-app.pages.dev/">Account sync edition</a>
  · <a href="#run-locally">Run locally</a>
  · <a href="./DEVELOPMENT.md">Developer guide</a>
</p>

**ResumeMatch** compares a job description with your resume and shows which lines support each requirement. Use the report to revise your draft, practice interview answers, and save a version for each application. Scans are free and run in your browser without an account.

**Match Studio** keeps the report, resume editor, cover letter, interview practice and action plan together. Move between them without re-uploading the resume or pasting the job again.

## Explore a sample report

Select **Try a sample scan** to see how a fictional candidate matches a Product Designer role. The sample scores **73/100** and covers **8 of 12 skills**.

Open **Match report → Skills & keywords** to see why. The report finds **Figma** in a bullet about building a design system with 68 reusable components. It flags **A/B testing** as missing. If the candidate ran a test, they could describe the two variants and the outcome.

The matcher prefers a specific accomplishment over a list of tools when it shows evidence for a skill. It skips statements like “I haven’t used Python or SQL.” Review the quoted line before relying on a match. The rules can miss context in complex sentences.

<details>
<summary><strong>How the score is calculated</strong></summary>

| Match factor | Weight | Sample score |
| --- | ---: | ---: |
| Skills | 45% | 67% |
| Relevant experience | 30% | 72% |
| Keywords | 15% | 78% |
| Formatting | 10% | 100% |

If the posting provides no skills or keywords to compare, the remaining factors share the weight proportionally.

The separate **ATS estimate** weighs structure (35%), work examples (40%), and clarity (25%). With a job description, it combines 70% of the match score with 30% of those resume checks. Both scores are editing guides. Employers may evaluate the same resume differently.

</details>

## Work on your application

1. **Add your resume.** Paste text or upload a text-based PDF, DOCX, or TXT file up to 50 MB. Check the extracted text before scanning.
2. **Compare it with a role.** Paste the job description and select **Analyze match**. Leave the posting blank for a resume-only review.
3. **Refine your draft.** Review suggested edits, compare changes with the original, and rescan. Compatible browsers also offer on-device AI polishing. Export an editable DOCX or print to PDF.
4. **Prepare and track.** Draft a cover letter, practice answers using examples from your resume, and link a saved version to the role in **Job tracker**.

<details>
<summary><strong>Document limits and language support</strong></summary>

Matching is designed for English. ResumeMatch reads up to 25 PDF pages and accepts 40,000 resume characters and 22,000 job description characters. For scanned images, use OCR first or paste the text. Convert older `.doc` files to `.docx` before uploading.

</details>

## Find related experience with Python

The optional local edition can connect different descriptions of similar work. For example, it can suggest “assisted guests at a busy front desk” for a customer service requirement. Under **Match report → Evidence → Related experience**, review the excerpts and select **Find related examples**. A FastAPI service on your computer compares the selected text and returns possible examples. These suggestions leave the score unchanged.

## Privacy and storage

Original files stay on your device. Where saved text goes depends on how you use the app.

| Mode | Where your work is saved |
| --- | --- |
| Guest | Unencrypted in the current browser on this site. |
| Device profile | Encrypted in the current browser. A forgotten device password cannot be recovered. |
| Online account | Sign in with Google or verified email on the [hosted app](https://resumematch-app.pages.dev/) to sync jobs, drafts, and saved versions, including resume text. |

### Move your work to another browser

1. Open **Workspace settings → Security & data → Export saved data**. Keep the JSON file private. It contains readable resume text, drafts and job notes.
2. In the destination browser, open the workspace you want to use. Choose **Security & data → Restore backup** and select your file.
3. Review the destination, additions and skipped records. Confirm to add new jobs and versions. The current scan and existing records stay in place.

Use this process to move guest work between the GitHub Pages and account editions. An online restore syncs the added records to Firebase. [Read how recovery works](./ACCOUNTS.md#restore-a-backup).

## Run locally

For the offline edition, download the repository and open `index.html` in a browser. It includes the scanner, document readers and editor.

For development, use Node.js 22.13 or later and npm.

```sh
git clone https://github.com/Shawn0779/ResumeMatch.git
cd ResumeMatch
npm ci
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). This server uses device profiles unless you supply your own Firebase configuration.

<details>
<summary><strong>Run the Python edition or verify a change</strong></summary>

From the same repository, use Python 3.10 or later. On macOS or Linux, run the following after `npm ci`.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r backend/requirements.txt
npm run start:python
```

Open [127.0.0.1:4174](http://127.0.0.1:4174/). On a Mac, you can also use `Open-ResumeMatch.command` after installing the Python dependencies.

Run `npm run verify` with the environment active to check both TypeScript projects, run the JavaScript and Python tests, evaluate matching on fictional examples, audit accessibility and page size, and validate the builds.

</details>

## Inside the project

| Area | How it works |
| --- | --- |
| [Interface](./src/ui) | React and TypeScript views for Match Studio, Job tracker and Versions |
| [Scoring](./src/engine.mts) | A browser worker compares skills, experience and keywords against the job description |
| [Related experience](./backend/related.py) | Python uses shared English topics and claim rules to suggest other examples |
| [Accounts](./ACCOUNTS.md) | Local storage, encrypted device profiles and optional Firebase sync |
| [Build](./DEVELOPMENT.md#build-and-test) | esbuild produces the standalone app and the separate Worker bundle |

GitHub Pages serves the generated `index.html` on `main`. Make changes in `src/`, run `npm run verify` and commit the rebuilt page with the source. The [developer guide](./DEVELOPMENT.md) covers local testing and hosting. The [account guide](./ACCOUNTS.md#verification) includes the two-session sync test.

---

Built by [Shawn Takhirov](https://github.com/Shawn0779) · [LinkedIn](https://www.linkedin.com/in/shawntakhirov/)

[Report an issue](https://github.com/Shawn0779/ResumeMatch/issues) using fictional resume data to keep personal details private.
