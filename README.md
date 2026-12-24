<h1 align="center">
  <a href="https://resumematch-app.pages.dev/">
    <picture>
      <source media="(max-width: 680px)" srcset="./.github/resumematch-mobile.svg">
      <img src="./.github/resumematch.svg" width="100%" alt="ResumeMatch — Resume analysis and job tracking">
    </picture>
  </a>
</h1>

<p align="center">
  <strong><a href="https://resumematch-app.pages.dev/">Open ResumeMatch</a></strong>
  &nbsp; · &nbsp; <a href="https://shawn0779.github.io/ResumeMatch/">GitHub Pages</a>
  &nbsp; · &nbsp; <a href="#run-locally">Run locally</a>
</p>

**ResumeMatch** compares a job description with your resume and shows which lines support each requirement. Use the report to revise your draft, practice interview answers, and save a version for each application. Scans are free and run in your browser without an account.

## Explore a sample report

Select **Try a sample scan** to see how a fictional candidate matches a Product Designer role. The sample scores **73/100** and covers **8 of 12 skills**.

Open **Skills & keywords** to see why. The report finds **Figma** in a bullet about building a design system with 68 reusable components. It flags **A/B testing** as missing. If the candidate ran an experiment, that’s a good place to add what they tested and what changed.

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

## Privacy and storage

Original files stay on your device. Where saved text goes depends on how you use the app.

| Mode | Where your work is saved |
| --- | --- |
| Guest | Unencrypted in the current browser on this site. |
| Device profile | Encrypted in the current browser. A forgotten device password cannot be recovered. |
| Online account | Sign in with Google or verified email on the [hosted app](https://resumematch-app.pages.dev/) to sync jobs, drafts, and saved versions, including resume text. |

Before clearing browser data, use **Security & data → Export saved data**. Keep the exported JSON private because it contains readable text.

## Run locally

Open `index.html` in your browser after downloading the repository, or start a local server with Python 3.

```sh
git clone https://github.com/Shawn0779/ResumeMatch.git
cd ResumeMatch
python3 -m http.server 8000 --bind 127.0.0.1
```

Visit [127.0.0.1:8000](http://127.0.0.1:8000/). No build step or account is required.

<details>
<summary><strong>Implementation and hosting</strong></summary>

The static app bundles HTML, CSS, vanilla JavaScript, PDF.js, and Lucide in `index.html`. A Web Worker runs the English matching engine locally. Library notices are available under **Help → Credits**.

GitHub Pages serves `main` from the repository root. Both GitHub Pages and local copies support guest access and device profiles. The hosted app adds optional Firebase sync through separate configuration. Cloudflare Pages applies the response headers in [`_headers`](./_headers).

</details>

---

Built by [Shawn Takhirov](https://github.com/Shawn0779) · [LinkedIn](https://www.linkedin.com/in/shawntakhirov/)

[Report an issue](https://github.com/Shawn0779/ResumeMatch/issues) using fictional resume data to keep personal details private.
