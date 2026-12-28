# ResumeMatch accounts

The [GitHub Pages edition](https://shawn0779.github.io/ResumeMatch/) and the Python server support guest storage and device profiles. The [hosted account edition](https://resumematch-app.pages.dev/) adds Firebase sign-in and cross-device sync. Keep using the same browser and address for guest and device saves.

## What is saved

Choose **Sign in** in the header. Jobs, their stages, notes and follow-up dates are saved as you work. **Save version** preserves a snapshot of the extracted resume text, job description, application details and drafts. The original PDF or DOCX is never synced.

**Remember this scan** appears after a signed-in user runs a comparison. Turning it on saves a working copy and reopens it at sign-in. Draft and application-detail edits update that copy after 650 ms of inactivity. New unrelated scans stay private until explicitly saved. Turning it off keeps the last copy in Versions and stops automatic saving. Delete that copy in Versions to remove it.

Open the workspace menu and choose **Add name** or **Edit**. Save a display name of up to 60 characters, or clear it and choose **Remove name**. An online account starts with its Firebase display name when available. Editing it only updates the ResumeMatch Firebase Auth profile. Device profiles keep the name inside the encrypted workspace. Guest names stay in this browser and are removed when clearing the guest workspace. Names are separate from resumes, application drafts, backups and guest imports.

The profile menu includes **Copy guest saves**, **Refresh saved data**, **Security & data** and **Sign out**. Open **Security & data** to review how saves are stored, export a copy, or clear the workspace. Accounts with a linked email password can request a reset there after confirming the address. Copying requires confirmation. It leaves the unencrypted guest originals in this browser. Account exports are plain JSON and should be kept private. Clearing saved work keeps the account active.

## Restore a backup

In **Security & data**, choose **Restore backup**. Open a ResumeMatch JSON export up to 50 MB. Review the destination and counts, then confirm the restore. Cancel to leave the workspace unchanged. Guest records stay in the current browser. Device profiles encrypt imported records. Online accounts sync the additions to Firebase.

The importer reads the original `versions` and `jobs` arrays. It keeps existing records when IDs or normalized job links match. A missing version link leaves the job unlinked. Automatic reopening, profile names, login details, original document files and unsaved edits are excluded. Check **Versions** and **Job tracker** before clearing data on the original device.

If the browser is full, the account has unsaved edits, or a record has changed elsewhere, keep the original backup. Export any local changes before refreshing or switching workspaces. You can retry the same file without creating duplicates.

## Where accounts live

| Build | Identity | Storage and recovery |
| --- | --- | --- |
| HTML opened from disk or a site without Firebase settings | Email and password for a device profile | Encrypted IndexedDB in one browser with encrypted local storage as fallback. No email verification, recovery or cross-device access. |
| Static site with the Google project connected | Verified email and password or Google | Firebase Authentication and Cloud Firestore. The account ID determines the workspace. Password reset is available by email. |
| Separate private Sites Worker | The existing host sign-in and session gateway | Existing browser data remains scoped to the host's user ID. The external Firebase login is for the static web build. |

For a device profile, choose a unique password of at least 12 characters. Only a salted email-derived lookup identifier, salt, revision, IV and ciphertext are stored in the vault. The email identifier is a lookup hash and is susceptible to guessing. PBKDF2-HMAC-SHA256 derives a non-exportable AES-GCM key using 600,000 iterations and a random 16-byte salt. Every write has a fresh 12-byte IV and authenticated record identity and revision. Choosing **Remember me here for 30 days** stores the non-exportable unlock key in IndexedDB along with a 30-day app expiry. Anyone using the same browser profile could open it during that period. Sign out to remove the remembered key or use **Turn off automatic unlock** in **Security & data** to remove it without leaving the current session. The application cannot recover a forgotten device password.

A downloaded file and an HTTPS site have separate storage. Moving or renaming an HTML file can change its storage origin. Open the same file in a normal browser with site storage enabled. Clearing browser storage removes device profiles. The guest scanner works without an account.

## Connect a Firebase project

Use a dedicated Firebase project for a separate deployment. Replace the public settings before building for that project. To build with device profiles only, omit `firebase.web.json` from the project root.

1. In the [Firebase console](https://console.firebase.google.com/), register a **Web** app. In Authentication, enable **Email/Password** and **Google**, select the project's support email, and add the exact production hostname under **Settings → Authorized domains**. Add localhost separately only when testing locally.
2. Create a Cloud Firestore database in production mode. Publish the rules from `firestore.rules` in the Rules editor. These rules restrict the `resumeMatchUsers/{uid}/records` collection to the verified owner. Use a project dedicated to ResumeMatch or merge with other reviewed policies. A broad allow rule in another match can defeat this restriction.
3. Copy the web app’s four public fields into `firebase.web.json` alongside `package.json` as valid JSON. Use `apiKey`, `authDomain`, `projectId` and `appId`. Use the Google-provided `PROJECT_ID.firebaseapp.com` authentication domain. Keep all admin keys, OAuth client secrets and service account files out of the site and ZIP.
4. Run `npm run pages`. It generates `ResumeMatch-Cloudflare.zip` with the static app, service worker, web manifest, two icons, header policy and validated public settings. For an existing ZIP, replacing the empty `firebase.web.json` at its root with those four fields works too. Upload only the public ZIP to the intended Cloudflare Pages project. Firebase Hosting can also read its own public settings at `/__/firebase/init.json`.
5. Test on the authorized HTTPS hostname. Create an email account and confirm the link, sign in, enable **Remember this scan**, and save a job. Verify another account sees its own empty workspace. Sign back in on a second browser and check both records. Test password recovery and a Google popup. A wrong-domain or disabled provider error must be fixed in Firebase.

The browser loads Firebase Web SDK 13.4.0 from Google's CDN only when valid web settings are present. Google sign-in uses the official provider popup. Firebase handles password storage, verification, reset and session persistence. Unchecked online sessions use the current tab. The app does not store cloud passwords. Firestore stores the user-saved text, so update the public privacy notice for the production deployment and choose an appropriate region.

Account saves are serialized. Transactions check the previous data before replacing or deleting a record. If another device changes a record, the app flags the conflict. Export unsaved changes before loading the saved copy. A single record can contain up to 900,000 UTF-8 bytes. At most 450 record changes can be sent in one operation. Remove smaller groups first for larger workspaces.

## Verification

Run `npm test` for the account, scanner and server checks. The tests exercise real Web Crypto encryption, wrong passwords, tampering, profile isolation, mocked Firebase sign-ins and transactions, and UI behavior with a DOM fixture. Use `npm run test:browser` with Playwright and Chrome for interactive coverage. Verify live sign-ins and deployed database permissions separately before launch.

### Test cross-device sync locally

Use the Firebase CLI, a compatible Java runtime and the Firebase JavaScript SDK. With the project dependencies installed, run the following from the repository root.

```sh
npm install --no-save firebase@13.4.0
firebase emulators:exec --project demo-resumematch --only auth,firestore "npm run test:sync"
```

The test uses two independent app sessions, temporary email addresses and the local [Firestore rules](./firestore.rules). It verifies email confirmation, job and draft syncing, rejection of stale edits and separation between users. It rejects non-loopback emulator addresses. An expected permission-denied warning may appear during the cross-account deletion check. The test checks the local verification link. Actual email delivery and the Google sign-in popup need a separate check on an authorized host.

Official references include [Firebase password sign-in](https://firebase.google.com/docs/auth/web/password-auth), [Sign in with Google](https://firebase.google.com/docs/auth/web/google-signin), [Firestore rules](https://firebase.google.com/docs/firestore/security/rules-conditions) and [Firebase web configuration](https://firebase.google.com/docs/web/setup).
