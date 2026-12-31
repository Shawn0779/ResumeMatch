# Developing ResumeMatch

[Overview](./README.md) · [Accounts](./ACCOUNTS.md) · [Interaction design](./ResumeMatch-Interaction-Spec.md)

## Start here

For the fastest offline check, open the [portable edition](https://resumematch-app.pages.dev/offline) or build and open `standalone/ResumeMatch.html` in a modern browser and select **Try a sample**. A downloaded file and a local server have separate browser storage.

For local development, install Node.js 22.13 or newer. Run `npm ci`, then `npm start`. Open [127.0.0.1:4173](http://127.0.0.1:4173/). Restart the command after changing source files. The server rebuilds the app and reads public Firebase settings if you have supplied them.

On macOS, install the [Python dependencies](#find-related-experience-with-local-python) once before using `Open-ResumeMatch.command`. The launcher opens [127.0.0.1:4174](http://127.0.0.1:4174/) and starts the local service if needed. Keep the Terminal window open while using the app. Press Control-C to stop.

## Match Studio

Start in **Match Studio**. Upload or paste your resume and choose **Scan resume** to see the estimated ATS score and specific edits in **Resume review**. Add a job description before scanning and **Analyze match** opens the **Match report** first. You can also choose **Add job posting** after a resume-only scan.

The report, resume, cover letter, interview prep and action plan share one application. Selecting **Job tracker** or **Versions** and returning to **Match Studio** brings you back to the last tool you used.

- In **Evidence**, choose **Needs review**, **Required** or **Preferred** to narrow the report. Select an active filter again to show all lines. Filters appear only when they narrow the results. In **Skills & keywords**, select a skill to see which line supports it. Choose **Show in draft** to jump to the corresponding text in the editor.
- Use **Add**, **Remove** and **Improve** to filter suggestions. Choose **Show in draft** to jump to the relevant line. Edits rescore locally after a short pause. **Rescan draft** runs the check immediately.
- The match report updates with your edits and shows the difference from the original. New documents use the updated resume. Existing writing stays as you left it until you choose **Refresh draft**.
- **Edit inputs** lets you change the posting or replace the resume. **Back to Match Studio** cancels those input changes. Changing only the posting keeps your resume and drafts together.
- On a phone, choose **View suggestions** to jump below the draft. **Back to draft** returns focus to the editor.
- Choose **Compare** to check the original and revised ATS estimates. With a job posting, you can also see the change in job match and which skills gained or lost supporting text. The comparison also shows when a skill moves from a mention to a work example or loses its example. **Changes only** highlights additions and removals. Turn it off to read both resumes in full.
- Choose **DOCX** to export the current draft or **Save version** to keep the original and your drafts together. Under **Versions → View**, choose **Download draft** or **Download original** without replacing the active scan. Versions with an unchanged resume offer one download.
- **Compare versions** opens when there are at least two saved resumes or one save plus a current scan. By default it compares the two most recent saves, or a single save with the current scan. Choose a common posting or resume checks alone. The existing worker rescans each valid draft, falling back to its original with a visible label if incomplete. Changing a selection discards pending results. Neither the saved scores nor the active scan change.
- A saved version shows the word count of the scored resume. If the revised text is too short to score, the card labels the original count and flags the unfinished draft.

The estimated ATS score is a text-based ResumeMatch rubric. A resume-only scan counts up to 35 points for structure, 40 for distinct work examples, action verbs and results, and 25 for clarity. With a job posting, the estimate combines 70% job match with 30% resume checks. An employer's parser and ranking rules can differ. The score cannot predict an interview.

### Score review

Open **Review my score** from Match report or Resume review. The **Points** view uses the active scan’s category weights. It distributes rounding across categories so the gap equals 100 minus the displayed score. **Skills** appears when the scan includes a posting with identified skills. A correction recalculates skill coverage for that review. It never changes the source report or the saved application.

**Bullets** checks up to 160 work examples for repetition, similar phrasing, vague openings and long lines. It retains original line numbers, including blank lines, so duplicate text can be selected unambiguously. Transfer suggestions pair an action with a related phrase in the posting. These suggestions do not affect scoring.

`score-review.test.mjs` checks point totals, review isolation, source indices, comparison gaps and accessibility of the three panels in the assembled app.

### Qualification matching

The browser worker and the inline fallback call the same TypeScript engine. The Python service remains optional. Matching uses English text and runs locally without a network request.

- **Priority.** Section headings set a default. Inline phrases such as “is a plus” override it for a clause. Repeated skills count once. An explicit requirement takes precedence over a preference. The engine keeps up to 32 requirement rows with required lines first in the selection, then displays them in posting order.
- **Coverage.** Required, general and preferred entries carry weights 3, 2 and 1 inside the skills and experience categories. A skill mention counts toward coverage even if the evidence is weak. A skills list alone cannot make a requirement a strong match. The experience score uses the closest source excerpt, overlap with the posting and evidence of action.
- **Duration.** Use the lower end of numeric or written ranges. Prefer the longest relevant explicit statement over estimated dates. Otherwise combine overlapping employment intervals once, measuring elapsed months between endpoints. Year-only dates use January. Open-ended roles use the current UTC month. The third argument to `scan` can fix that month in tests.
- **Limits.** Dated roles indicate possible exposure. They cannot establish time spent on a particular task and stay marked for review. Gaps in employment do not count. Title labels describe wording only. Scoring cannot verify a credential, infer a person's age or determine an employer's eligibility rules. Alternative qualification paths and unusual date formats may need manual interpretation.

Run `node --experimental-strip-types --test qualifications.test.mjs` for focused regressions. The benchmark uses fictional profiles in software, healthcare, retail, logistics, education, hospitality, finance, marketing, HR and maintenance. These checks catch regressions in known examples and do not estimate real-world hiring accuracy.

### Find related experience with local Python

This optional edition looks for an additional work example for each requirement. For instance, a posting might say “customer service” while a resume says “helped shoppers.” The Python service ranks lines that share a topic and skips the example already shown. Treat the suggestions as leads to review. They never change your score.

After `npm ci`, use Python 3.10 or newer. On macOS or Linux, run these commands from the project root.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r backend/requirements.txt
npm run start:python
```

1. Open [the local app](http://127.0.0.1:4174/) and select **Try a sample scan**.
2. In **Match report → Evidence**, open **Related experience**. Use **Review excerpts** to inspect the requirements and resume lines.
3. Select **Find related examples**. Expand a marked requirement to inspect the proposed line and the topic it shares with the posting.

The scan runs in your browser. Only the last step sends the previewed text and line positions to FastAPI on this computer. The service returns positions and topic labels and does not save the excerpts. It runs on the loopback interface with access logging disabled. Keep this development server local.

Guest saves and device profiles belong to this address. The Python edition has no online account sync. The standalone HTML, Pages and private Worker editions all work without Python.

## Accounts and memory

Use **Sign in** to open an encrypted device profile or, on a configured website, an online account. **Remember this scan** reopens a saved comparison at sign-in and updates its drafts. The [account guide](ACCOUNTS.md) covers the Google project, verified email, privacy, data recovery and deployment checks.

## Appearance and quick tracking

Select the sun for Light, moon for Dark or display for System. The default is System and the choice is remembered in local browser storage when available. On small screens, use the appearance icon in the header or the profile menu.

Drop a job link on the Job tracker tab or paste one inside the tracker. A valid link saves automatically. Typing a URL and pressing Enter also works. Stage and date default to Saved and today. Edit is optional. Repeated links preserve notes and stage. Role and employer suggestions come from the URL or dropped title. The tracker never fetches a posting page. Opaque links remain usable with a source label or job ID.

The tracker searches all records before applying the selected stage and ordering. List pagination limits rendering to six cards. The board groups the ordered results by stage, while CSV uses the full ordered selection across pages. Keep the export columns explicit. The download includes posting URLs and version names, and excludes notes, resume contents and account fields.

## Static hosting

GitHub Pages and Cloudflare Pages share the same `index.html` build. The production account package adds the Google Search Console verification tag from `scripts/public-site.mjs`. Keep the tag in place after verification. A new hostname needs its own ownership check. Change the source under `src/` or `scripts/`, run `npm run verify` and commit regenerated changes to `index.html`, `pdf-reader.json`, `career-tools.json`, `sw.js`, `robots.txt` and `sitemap.xml`. Keep the sample at 71/100 with 8 of 12 skills, or update the README and illustrations if scoring changes intentionally.

The browser registers the service worker after page load. It caches the public page, icons, manifest and PDF reader for offline use. The page and worker verify the same reader digest. Requests for account settings, authentication or saved data bypass the cache. The standalone and private Worker editions embed the reader and omit the public search metadata.

Run `npm run pages` to build `ResumeMatch-Cloudflare.zip`. The [allowlist](./scripts/pages-files.mjs) includes the app, search files, error page, portable download, [response headers](./_headers) and public configuration. Without a local `firebase.web.json`, the configuration is empty. See [Accounts](./ACCOUNTS.md) for setup. Keep local settings and deployment archives outside Git.

### Launch and custom domains

The [public site settings](./scripts/public-site.mjs) define the account homepage used for canonical links, sharing, app metadata, the sitemap and production checks. GitHub Pages remains a guest workspace under `/ResumeMatch/`. The sitemap contains the homepage, six application guides, the LinkedIn editor and About. Saved work has no public URL.

Edit the public pages under `src/guides/`. The build generates a directory with an index file for each entry and a shared `guides.css`. Commit the generated pages alongside the sources. Only declared directories with a single regular index file are allowed in the account package. The social preview chart is stored in `.github/match-preview.svg` and rendered at 1200 × 630 as `match-preview.png`. Keep its values aligned with the sample report.

The public entry fragments open the builder, a fresh scanner or a specific sample tool. These fragments never supply resume text. Calendar export uses date-only events for open jobs. It includes job identifiers, titles, companies and dates. No account credentials, application notes or resume contents are included. See [the pilot plan](./TESTING.md) for manual checks.

1. Before changing the hostname, confirm ownership and connect it to the existing Cloudflare Pages project. Keep the original addresses active. Browser storage is specific to each origin. [Export guest and device work](./README.md#move-your-work-to-another-browser) before switching.
2. Check HTTPS and add the verified hostname to the existing Firebase project's authorized domains. Test Google sign-in, sign-out and sync with a dedicated account on the new hostname.
3. Update `account` in the site settings and the public links in the README and guides. Rebuild and publish both editions using the [release checks](#publish-the-account-edition). Avoid redirecting existing users away from their stored work.
4. Confirm the homepage, icons, error page, PDF import and offline download. Use the canonical site's `/sitemap.xml` for search submission after ownership verification.

## What works locally

- Import a text-based PDF, DOCX or TXT resume of up to 50 MB, or paste plain text. The scanner processes up to 25 PDF pages and 40,000 resume characters locally. Inspect extracted text before scanning. PDFs with multiple columns can have reading-order problems. Image-only files require external OCR. Legacy binary DOC files are unsupported.
- Compare the resume to a job description and review the requirement evidence, skills, wording, readability and suggested changes. Use the text-based score as a guide, never as an employer’s rating.
- The local English matcher builds inverse-frequency word vectors and class centroids from the bundled examples. Related phrases, literal skill names and experience lines contribute separately. It uses a small transparent statistical model. There is no MiniLM download, paid API or external call for a standard scan.
- The builder orders nonempty sections with `src/builder.mts`. The paper preview, print surface and Word writer share the line styles in `src/resume-style.mts`. Format choices are validated and saved as browser preferences, separate from accounts, backups, resume text and scores. A template change in Resume review affects only the presentation.
- `src/readiness.mts` checks draft text on demand, including incomplete edits. It looks for contact patterns, common placeholders and likely employer differences in greetings and application phrases. A missing letter is optional. The checks never change a score or block an export. A company edit updates the application details and leaves existing drafts intact.
- The initial rewrite uses constrained phrasing edits on the original text. Letters, interview prompts and suggestions use evidence ranked by the local matcher, with editable templates. Check all generated wording before submission. Long drafts are split into selectable sections before model editing. Applying a suggestion keeps the text outside the chosen section. **Polish draft** lets you review and apply local wording and spacing edits. Optional **AI polish** uses a compatible on-device language model or a connected server. Both are free for users.
- **Compare** highlights revised resume lines. Review the text and any new numbers before applying model output. **Undo** and **Redo** step through up to 25 changes per document in the current scan. The editor groups adjacent typing and deletion. A new edit clears redo. History lives in a weak map keyed by the active draft and is excluded from snapshots, backups and sync. Double-check facts even when no warning appears.
- **Interview prep → Practice** pairs an answer with a requirement and, when available, a related resume line. A local similarity model and writing cues suggest ways to clarify your contribution and results. Add an answer to the draft if you want it included in a saved version. Other practice text stays in memory.
- In browsers that support local workers, each comparison uses a temporary web worker. Navigation or input changes cancel stale scans. A synchronous fallback keeps scanning available in restricted file viewers.
- Download editable Word files. Use the print view for PDF output. The exported Word document uses a simple text layout and does not retain the original file styling.
- Save versions to capture input text, the role, and drafts. Restore a saved version, attach it to a tracked job, filter by stage and add interview or follow-up notes. Use **Security & data** in the workspace menu to export saved records as JSON or clear the workspace.
- Guest storage is unencrypted and browser-specific. Device profiles encrypt their own records. Both depend on the file location or web origin. A private browser session can discard saves. Export before clearing data or moving the file. Cross-device sync requires an online account.

## Project structure

| Area | Source | Responsibility |
| --- | --- | --- |
| Workspace | `src/ui/` | React and TypeScript components for navigation, scanning, Match Studio, the job tracker and saved versions |
| Matching | `src/engine.mts`, `src/qualifications.mts`, `src/experience.mts`, `src/language.mts`, `src/writing.mts`, `src/scoring.mts`, `src/topics.json`, `src/claim-patterns.json` | Typed local matching, skill detection, writing tools, scoring rules and English topics for browser and worker scans |
| Draft comparison | `src/comparison.mts`, `src/resume-text.mts`, `src/ui/comparison.tsx` | Compare matching skills and changed lines, including repeated bullets, without altering either version |
| Document handling | `src/documents.mts`, `src/word.mts`, `src/pdf.mts` | Read PDF, DOCX and TXT files locally, export Word documents and save JSON backups |
| Accounts and saved data | `src/workspace-data.mts`, `src/device-accounts.mts`, `src/firebase-accounts.mts` | Validate saved workspaces, open encrypted device profiles and sync verified accounts |
| Job tracker | `src/job-links.mts`, `src/tracker.mts`, `src/pipeline.mts` | Identify postings locally, manage stages and reminders, search, sort and export filtered jobs |
| Browser integration | `src/main.ts`, `src/report.ts`, `src/records.ts`, `src/actions.ts`, `src/account-ui.ts`, `src/motion.ts`, `src/appearance.mts`, `src/appearance-ui.ts`, `src/prompts.mts`, `src/server.mts` | Typed application state, scan lifecycle, commands, dialogs, storage, theming, motion and Worker backend |
| Optional local analysis | `backend/app.py`, `backend/related.py` | FastAPI endpoint and phrase matching using the shared topics and additional synonyms |
| Assembly | `src/browser.mts`, `scripts/app-code.mjs`, `scripts/assemble.mjs` | Bundle the browser modules and matching engine with esbuild, then embed them in the standalone and Worker editions |

## Build and test

After installing the Node packages and activating the Python environment, run `npm run verify` to check types, run both test suites and the benchmark, then build and validate the Worker and standalone app. This command runs locally and does not publish anything.

- Run `npm ci` once, then `npm run typecheck` to check the React components, document handling, account storage, scoring rules, job links and motion calculations.
- `npm run benchmark` uses Python 3 and Node to check fictional examples against the local matcher. It exits with a failure if a skill is missed or incorrectly credited. The benchmark also checks the Python suggestions, including negated examples. It needs only the Python standard library and the Node environment above.
- `npm run test:python` runs the local matcher and HTTP tests with the Python environment above activated.
- `npm test` rebuilds the bundle and runs the Node tests. The suite uses Node's built-in SQLite and a jsdom fixture. It checks document round trips, input limits, account storage and conflicts between saved copies. Cloudflare and Firebase calls are simulated.
- `npm run build` assembles the private Worker and standalone edition. On Windows run the Bash build script from a Bash shell. `node scripts/assemble.mjs` also regenerates the Worker entry and offline HTML independently.
- `npm run validate` calls the built Worker locally, compares its interface with the standalone build and checks that the Python endpoint stays local.
- [Run the Firebase emulator test](./ACCOUNTS.md#verification) to check sign-in, sync, isolation and conflict handling against the project rules.
- `npm run test:browser` is a separate end-to-end test with Playwright and a local Chrome installation. Install Playwright as a development dependency first. Optional QA_DIR points to an existing screenshot directory and TESTPDF points to a text-based PDF fixture. Use fictitious documents.
- The motion and material decisions, measured constants and manual acceptance checks are in **ResumeMatch-Interaction-Spec.md**.

## Release checks

The browser bundle uses esbuild for syntax and Terser for local name shortening. Terser is a build dependency only. Keep headroom in the compressed size checks because gzip output can differ across build machines.

Run `npm run verify` before committing. The [GitHub Actions workflow](./.github/workflows/verify.yml) checks pushes to main, Phase 1 through Phase 5 branches, pull requests and manual runs. It rebuilds the app in a clean checkout and fails if any generated public file is stale. A separate job exercises two sessions using the Firebase emulators. The checks have read access and require no production credentials. The Pages deployment runs independently of verification. Use a pull request to see checks before merging.

- `npm run audit` runs axe-core in a simulated DOM across the scanner, sign-in and profile creation, resume builder, match report, application checklist and ZIP download, resume format, required filter, skill evidence, resume editor, live changes, mock interview, dashboard, tracker, job form, board, versions, version comparison, security dialog, Match Lab, follow-up schedule, message editor and offer comparison. The script checks selected text and background colors separately in both themes. It caps markup through startup at 560 KiB and the gzipped public page at 197 KiB. Together the page and optional tools must fit within 210 KiB compressed. The standalone gzip limit is 750 KiB. Keyboard, screen reader and physical device tests still matter.
- The build includes Lucide icons referenced by literal name in the compiled scripts. Add a literal for each new icon and cover the view in the audit, which checks for empty icon markup.
- The match report, review, comparison, dashboard, tracker and practice styles travel in an inert template. On opening the workspace, the app inserts them before the final glass overrides, with no network request.
- Score review, Match Lab, follow-ups and offer comparison share a deferred React module in the web, standalone and Worker builds. The web build pins `career-tools.json` by digest and the service worker caches it alongside the PDF reader. The portable and Worker builds embed the same module and styles as inert JSON. Opening a tool imports it through a short-lived Blob URL with the existing React runtime. Only application code enters the Blob. The lab calls the regular scan worker sequentially, retains comparisons in memory and discards them on workspace changes. An idle scan worker is reused for up to 30 seconds. Cancellation or an error retires the busy worker immediately.
- The workspace and public guides share the palette and rim filter in `src/ui/lens.svg`. Keep optical effects outside print styles and respect reduced motion, reduced transparency, increased contrast and forced colors.
- The offline page keeps the PDF reader in an inert JSON block after the startup script. The browser reads this block only on a PDF import. All document readers still work without a separate download.
- `npm run pages` rebuilds the Cloudflare ZIP. Use the intended public Firebase configuration for the account edition. A checkout without those settings creates a device-only package.
- After publishing, run `npm run check:live`. It verifies both public builds, search files, true 404 responses, the standalone download, Cloudflare headers and the authorized Firebase hostname. The check makes read-only public requests, performs no sign-in and exits with a failure if either deployment differs. Allow time for deployment and cache refresh. Use the [account verification guide](./ACCOUNTS.md#verification) for separate sign-in and sync testing.

### Publish the account edition

The existing Cloudflare Pages project uses the static directory in [wrangler.jsonc](./wrangler.jsonc). Keep the account edition on its current hostname so browser saves remain available. The separate private Worker has its own build.

After the GitHub Pages deployment passes, put the intended public web settings in the ignored `firebase.web.json` and run `npm run pages:preflight`. This runs the local checks, prepares the ZIP, rejects unexpected files in the upload directory and checks the guest and account homepages against their respective builds. It also compares the public settings with the deployed account edition and checks the authorized domain. A deliberate change of Firebase project needs a separate migration.

For a direct upload, sign in with `npx --yes wrangler@4.177.0 login` and verify the target project and production branch in `npx --yes wrangler@4.177.0 pages project list`. After a successful preflight, run `npx --yes wrangler@4.177.0 pages deploy pages --project-name resumematch-app` from the production branch. Run `npm run check:live` after publication. The preflight and CI jobs never publish to the account site.

## Separate private Worker edition

The deployable entry is **worker/index.js**. Source files under **src** and **scripts/assemble.mjs** generate it. The build copies an optional local `.openai/hosting.json` into the output if present. The private deployment requires a D1 binding named `DB`. The SQL schema is under **drizzle**. Only the private Worker’s daily request counters use D1. Resume text and drafts are not written to the hosted database.

This Worker depends on the Sites identity boundary. The upstream service must authenticate the user and control the oai-authenticated-user-id header. Do not expose this handler directly on another host that allows callers to set that header. An independent deployment requires a verified identity adapter. The standalone edition can be served as a static demo with no server routes.

### Enable cloud writing

Keep secrets in server configuration only. Use the server variables CF_ACCOUNT_ID and CF_AI_TOKEN with access to Workers AI, or use a native Workers AI binding named AI where available. The model is @cf/google/gemma-4-26b-a4b-it. Optional cloud requests require a signed-in user on the trusted host, explicit review and a click on **Send to Cloudflare**. The public Pages site uses local drafting and does not send writing requests to Cloudflare. The input removes common phone numbers and emails but may contain identifying details.

The server enforces 5 attempts per account and 40 shared attempts per UTC day, 18,000 input bytes and a requested 1,050 generated tokens per call. Attempts may count even when generation fails. These limits reduce usage. They cannot guarantee a bill of zero. Validate the account’s actual remaining allowance and disable paid overages before enabling the live integration.

## Credits

Mozilla PDF.js 5.6.205 and Lucide 1.8.0 are embedded with their notices in **src/vendor.json**. The build also includes the React, React DOM and Scheduler license. See Help → Credits in the running application. No tracking or third-party font loader is included.
