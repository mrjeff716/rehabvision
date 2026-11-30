# RehabVision — Weekly Commit Audit

**Period:** Monday 23 – Sunday 29 November 2026
**Branch audited:** `main` at `5555161`
**Prepared:** 29 November 2026

---

## 1. Summary

| Metric | Value |
|---|---|
| Commits | 29 (21 feature commits + 8 merges) |
| Authors | `charbelabrass123-ui` (17), `mrjeff716` (12) |
| First / last commit | 24 Nov 19:42 / 29 Nov 15:12 (UTC+2) |
| Net change | 150 files, **+25,456 / −645** lines |
| Backend tests | **83 / 83 pass** (`node --test`) |
| Frontend tests | **38 / 38 pass** |
| Frontend lint (oxlint) | 0 errors, 15 warnings |
| Production build | Builds; main JS bundle **1.12 MB** (341 KB gzip), above Vite's 500 KB warning |

This week RehabVision went from a pose-coach prototype to a working two-sided product. It now has
paid physiotherapist plans with regional pricing and financial aid, document-based verification, a
patient-facing directory with ratings and paid featuring, an admin back-office, feedback, custom
exercises, model videos, private file storage on Cloudflare R2, and eight UI languages.

The code is generally careful. It checks inputs strictly, compares file types against their real
bytes, scopes every patient query to the linked physio, uses timing-safe login, hashes reset tokens
and has good test coverage of the business rules. The main risks are **(a)** places where the
published legal pages promise one thing and the code does another, **(b)** hosting configuration (since resolved: the site is on Vercel),
and **(c)** missing browser-security headers around a 7-day token kept in `localStorage`.

---

## 2. Commit log

| Date | Commit | Author | Change |
|---|---|---|---|
| 24 Nov | `18bdbce` | mrjeff716 | Add Western Armenian (`hyw`) language |
| 24 Nov | `dff1eaf` | charbel | Fix critical UI issues from an earlier audit (+908 lines) |
| 24 Nov | `e1f3250` | mrjeff716 | Forgot / reset password flow with emailed one-time links |
| 24 Nov | `23f737e` | charbel | Swiss-style frontend redesign, policy pages, audit fixes |
| 24 Nov | `64c9f0a` | mrjeff716 | Hosting setup: backend on Render (`render.yaml`); the frontend now runs on Vercel |
| 24 Nov | `6a6a61f`, `c3bfc32`, `c8e5d3b` | mrjeff716 | Merge `vercel-setup`, `fix/critical-ui-issues`, `redesign/swiss-frontend` |
| 24 Nov | `4524331`, `5139a1a` | charbel | French + Arabic translation (RTL); completed policy pages |
| 26 Nov | `d139cb6` | mrjeff716 | "Claude Configs" (removed the unused `netlify.toml`) |
| 26 Nov | `e86650c` | charbel | Business-plan features: plans, regions, verification, aid, billing; frontend redesign (+3,824) |
| 28 Nov | `db609f6`, `3536f1c` | mrjeff716 | Tailwind config; merge business-plan work |
| 28 Nov | `bfba7d8` | mrjeff716 | Uploaded documents moved to a **private Cloudflare R2 bucket** + migration script |
| 28 Nov | `7ec16aa`, `6221f8a`, `ad28709` | charbel | 5 more languages (es, de, it, tr + hyw wiring), translated reset email, themed dropdowns |
| 28 Nov | `75ac859` | charbel | Designed and animated dropdowns |
| 29 Nov | `7a646e8` | charbel | Per-plan exercise limits, 10 new exercises, physio custom exercises, admin page (+4,161) |
| 29 Nov | `63a1fa8` | charbel | Movement-tracking photo in features tile |
| 29 Nov | `7f6fc22` | charbel | Admin tabs, physio tracker, aid cap, mannequin positions, model videos |
| 29 Nov | `ef78886` | charbel | Admin can ban a physio site-wide and edit subscriptions by hand |
| 29 Nov | `c4c1699` | charbel | **Soft pause** after an unpaid subscription; mannequin top view and sliders |
| 29 Nov | `4e27202` | charbel | Physio's region is locked once verified; only admins can change it |
| 29 Nov | `3384aac`, `283f075` | charbel | Feedback from patients/physios, with an admin Feedback tab and replies |
| 29 Nov | `9a16ee8` | mrjeff716 | **Physiotherapists page**: public profiles, photos, ratings and notes, regional featuring (+6,555) |
| 29 Nov | `5555161` | mrjeff716 | Merge the official repo's `main` |

---

## 3. Feature audit

Each feature below lists what it does, how it is protected, and anything worth noting. Finding IDs
(H/M/L) refer to section 4.

### 3.1 Accounts, login and password reset (`routes/auth.js`, `middleware/auth.js`)
- **Works:** registration as patient or physio, 8–72 character passwords (the bcrypt byte limit is
  respected), bcrypt with 10 rounds, a 7-day JWT, and a constant-time login that uses a dummy hash
  for unknown emails, so attackers can't tell which emails are registered.
- **Password reset:** a 32-byte random token, only its SHA-256 hash stored, 30-minute expiry, single
  use. The response is identical whether or not the account exists, and the email is sent in the
  background so timing doesn't give it away either. Older sessions are cut off through `passwordChangedAt`.
- **Rate limits:** 100 requests/min/IP overall, 30 per 15 min on login, 5 per 15 min on forgot-password.
- **Bans:** checked both at login and on every authenticated request.
- Notes: tokens live in `localStorage` (M2), and the rate limiter is in-memory only (M4).

### 3.2 Physio verification (`routes/physioAccount.js`, `routes/docs.js`)
- **Required documents:** ID front and back, a selfie holding the ID, OPTL card front and back, OPTL
  dues receipt, degree, and workplace proof. Region and phone must be filled in first, and the physio
  must explicitly consent before submitting.
- **Uploads:** documents are locked while under review. Uploads are limited to 4 MB, checked by magic
  bytes (JPEG/PNG/WebP/PDF), and stored under random keys in **private R2** (or in MongoDB when R2
  isn't configured). Downloads are allowed for the owner or a reviewer only, with `no-store` and `nosniff`.
- **Approval:** an approval lasts 12 months, with a 30-day grace period after expiry. Approval
  triggers the referral free month for both physios. Only verified physios can be found or linked by
  patients.
- **Region lock (new):** a physio can't change their region while under review or after approval,
  because the region drives the price. Only admins can change it.

### 3.3 Pricing, plans and financial aid (`data/pricing.js`, `data/physioStatus.js`)
- **Plans:**

  | Plan | Price | Max patients | Max exercises per patient |
  |---|---|---|---|
  | Starter | $20/month | 10 | 3 |
  | Growth | $35/month | 25 | 6 |
  | Practice | $50/month | 50 | no plan limit (technical ceiling 50) |

- **Regional discount:** `min(50%, 0.5·(1−P/35) + 0.3·N)`, rounded to 5%. This gives 0% in Beirut
  and 50% in Akkar.
- **Aid tracks A–E:** early career 30% (once), income hardship 10/25/40%, war or displacement 20/30%,
  community pledge 20%, sponsored seat. Total discount is capped at **75%**, with a **$6/month floor**
  unless a sponsor pays. Aid lasts 6 months. A total above 50% needs two reviewers. Fraud means a
  12-month aid ban.
- **Other pricing:** annual prepay is 12 months for the price of 10. Pilot is month 1 free, then half
  price for 12 months.
- **Free first month:** a new physio is covered for 30 days (`TRIAL_DAYS`).
- **Payment:** a Whish/OMT reference is entered in-app and an admin confirms it. A physio must be
  verified before paying.
- **Soft pause (new):** 7 days (`PAY_GRACE_DAYS`) after coverage ends, the physio can still log in and
  their patients keep exercising, but they **can't take new patients or edit plans** (HTTP 402).
- The frontend and backend each keep a copy of `pricing.js` that must stay identical. Tests cover the
  formula.
- Findings: H2 and H3 (policy mismatch, plan switching), M1 (two-reviewer rule).

### 3.4 Patient ↔ physio linking and exercise plans (`routes/patient.js`, `routes/physio.js`)
- A patient looks up a physio by `PT-XXXXXX`, confirms the name, then links. Linking is refused if
  the physio is unverified, full or paused. Switching physio clears the old plan.
- **Assignment validation is strict.** Angles must be 0–180°. Start and target must sit inside the
  permitted range and be at least 10° apart. Reps must be 1–100. Stop criteria and **clinical
  clearance** are mandatory. Duplicate exercise/side pairs are rejected. The per-plan exercise cap is
  enforced.
- A physio can only reach patients linked to them (`findMyPatient`).
- **Flags:** a patient is flagged on fewer than 3 sessions a week, under 50% good reps, pain of 7/10
  or more, or any incident. Incidents and high pain sort first.
- Finding L1: a physio can see sessions recorded under the patient's previous physio. This is
  disclosed in the privacy policy.

### 3.5 Exercise sessions and pose coaching (`routes/sessions.js`, `frontend/src/pose/*`)
- Pose estimation runs **in the browser** with MediaPipe, using a self-hosted model and WASM. No
  video leaves the device; only angles and rep data are sent.
- **Server checks:** the server recomputes the totals itself. It caps a session at 1,000 reps and
  rejects empty sessions. It rejects `performedAt` more than 5 minutes in the future, which lets
  offline sessions sync later. Pain scores (0–10) and incident reports can be added afterwards with
  PATCH.
- New this week: a mannequin with position presets, a top view and sliders, model videos, and 10
  new exercises.
- Finding M3: sessions are not checked against the patient's actual plan.

### 3.6 Custom exercises and catalog suggestions (`routes/custom.js`, `data/customExercises.js`)
- A physio can create up to 100 custom exercises. They can't be deleted while assigned. A patient
  only receives the custom exercises in their own plan.
- A physio can suggest an exercise for the shared catalog. Admins get an auto-generated brief to
  approve or reject it.

### 3.7 Model videos (`routes/videos.js`)
- Each exercise can have either a YouTube link (only the ID is extracted, so no arbitrary URLs get
  through) or an uploaded MP4/WebM/MOV of up to 15 MB, checked by magic bytes.
- Only the owning physio and that physio's linked patients can stream an uploaded clip.

### 3.8 Physiotherapists directory, ratings and featuring (`routes/directory.js`, `routes/physioProfile.js`, `routes/adminDirectory.js`)
- **Visibility:** only physios who are verified, not banned, have consented to be listed and have a
  complete profile appear. Logged-in patients can search and filter by region, language, specialty,
  minimum rating and home visits.
- **Ranking:** a Bayesian prior (5 ratings × a cautious prior) stops a single 5★ from outranking a
  long good record. The average is shown only from 3 ratings.
- **Ratings:** a patient can rate only after a completed session with that physio. Each patient
  writes one rating per physio, and can edit or delete it at any time. Name display is optional
  ("Maria H." or Anonymous). The physio gets an email in their own language.
- **Moderation:** patients and physios can report notes. Admins can hide a note or remove a rating or
  photo. A physio can feature up to 3 notes, and only ones the patient agreed to feature.
- **Featuring:** 7, 14 or 30 days in the physio's own region, priced at days × price per day minus
  the regional discount. Admins confirm the Whish/OMT payment. There are 3 slots per region by
  default, always labelled "Featured".
- **Photos:** cropped to 512×512 on the device and served from an unguessable UUID key that changes
  with every new photo.
- Finding L2: the map link accepts any `https://` domain.

### 3.9 Admin back-office (`routes/admin.js`, `pages/AdminPage.jsx`)
- **Two ways in:** a shared admin account (bcrypt hash in an environment variable, 8-hour token that
  is cut off when the password changes) or a reviewer's own account listed in `ADMIN_EMAILS`.
- **Tabs:** queue (verifications, aid, payments, free months), physio tracker (full profile,
  subscription, documents, patient counts), manual subscription edits (plan, annual, paid-until,
  ±36 months, region), **site-wide ban** with a reason, lifting an aid ban, pilot toggle, catalog
  requests, feedback with replies, featuring settings and grants, reported notes and photos.
- Findings: M1, L3.

### 3.10 Feedback (`routes/feedback.js`)
- Four kinds (issue, feedback, idea, help). Messages are 5–2,000 characters, with at most 20
  unanswered messages per person. Admins reply in-app, and the user sees the reply in "my feedback".

### 3.11 Internationalisation and UI
- **Languages:** 8 in total — en, fr, ar (RTL), hyw, es, de, it, tr. Emails (reset and rating) are
  sent in the user's stored language.
- **Design:** the frontend was redesigned in a Swiss style with Tailwind and animated, themed
  dropdowns. A reduce-motion setting is respected (project rule).
- **Policy pages:** Privacy, Terms, Pricing/Refunds, Cookies and Accessibility, in every language.

### 3.12 Storage and hosting
- **R2:** an S3-compatible private bucket with no personal data in object keys. Orphaned files are
  logged, never exposed. A `moveDocsToR2.js` migration script is included.
- **Hosting:** `render.yaml` (backend on the Render **free** plan, which sleeps when idle and so has
  cold starts) and `frontend/vercel.json` (frontend on Vercel, with SPA rewrites).

---

## 4. Findings

### High

**H1. ~~`netlify.toml` was deleted in `d139cb6`~~ — Resolved.**
The website is hosted on **Vercel**. `frontend/vercel.json` already rewrites `/(.*)` to `/index.html`,
so deep links such as password-reset emails work. The leftover Netlify mentions were removed: the
privacy policy in all 8 languages now names Vercel, and so does the CORS comment in `server.js`.

**H2. ~~Published policies don't match the code~~ — Resolved (30 Nov).**
The Pricing page (all 8 languages) now follows the code: free first month (30 days), soft pause after 7 days with what still works, and plan changes that apply straight away. The Privacy and Cookies pages now list Cloudflare R2, feedback, model videos (and YouTube), physio-made exercises, bans and the admin physio view. The original finding:

| Topic | Policy says | Code does |
|---|---|---|
| Late payment | limited after **14 days** (`business.jsx:28`) | soft pause after **7 days** (`physioStatus.js:51`) |
| Free first month | not mentioned (except for pilots) | every new physio is covered **30 days** (`TRIAL_DAYS`) |
| Effect of a late payment | "viewing only" | physio can still remove patients; patients keep exercising |
| Smaller plan | takes effect **next billing month** | takes effect **immediately** (`physioAccount.js:160`) |
| Service providers | Vercel, Render, MongoDB, email | also **Cloudflare R2**, which holds ID documents, photos and videos |
| What we collect | — | feedback messages and replies, model videos, ban records and the admin physio tracker are not listed |

*Fix:* pick the intended rule for each row and update either `business.jsx` / `content/*.jsx` (all 8
languages) or the code. The attached Terms & Conditions follow **current code behaviour**.

**H3. Plan switching isn't tied to payment.**
`PUT /api/physio/billing/plan` changes the plan immediately, with no proration and no payment. A
physio paying for Starter ($20) can switch to Practice and get 50 patients and unlimited exercises
for the rest of the paid period. A downgrade checks the patient count but not `maxExercises`, so
existing plans can exceed the new limit until the physio next edits them.
*Fix:* make an upgrade "pending until paid" (or charge the difference). Make a downgrade start at
`paidUntil`, or check exercise counts.

### Medium

**M1. One person can satisfy the two-reviewer aid rule alone.**
`admin.js:172` counts the shared `admin` login and each reviewer login as separate reviewers. Anyone
who knows the shared admin password *and* has a reviewer account can approve more than 50% aid alone.
*Fix:* don't let the shared account count toward a second approval (or disallow it for aid above 50%),
and record who approved what.

**M2. No security headers; a long-lived token sits in `localStorage`.**
There's no `helmet` or Content-Security-Policy on the API or the site. The 7-day JWT is in
`localStorage`, so any XSS means account takeover. Documents (including PDFs) are served `inline`
from the API origin.
*Fix:* add `helmet` with a strict CSP on the API and on the static host. Add
`Content-Security-Policy: sandbox` to `/api/docs/:id` and `/api/videos/file/:id`. Consider shorter
tokens.

**M3. Session data is not checked against the assigned plan.**
`POST /api/sessions` accepts any built-in exercise, **any physio's** custom exercise id, and any
plan angles. Rating eligibility counts these sessions. A throwaway patient account could link to a
physio with free capacity, post one fake session, and leave a rating.
*Fix:* require `exerciseId`/`side` to be in the patient's current plan, and copy the plan from the
server instead of the request body.

**M4. Rate limiting is in-memory and per instance.**
Counters reset whenever the Render free instance sleeps or restarts, and they aren't shared if it
scales out. The 15 MB video upload is buffered in memory.
*Fix:* fine for a demo. Use a shared store (Redis or Mongo TTL) before launch.

**M5. The frontend bundle is 1.12 MB.**
A single chunk includes all 8 languages, the admin page and the pose code.
*Fix:* lazy-load the admin page, `pose/`, and each language with `import()`.

### Low

- **L1.** A new physio can see the patient's sessions from the previous physio (`physio.js:152`).
  This is disclosed, but limiting it to `physio: req.user._id` would be more private.
- **L2.** The map link on a profile accepts any `https://` host, which makes phishing links possible.
  Allow-list Google, Apple and OpenStreetMap map domains.
- **L3.** The shared admin password is trimmed (`auth.js:103`) but a reviewer's password is not
  (`auth.js:111`), so logins behave inconsistently.
- **L4.** There are 15 lint warnings, for example the unused `user` at `PhysioDashboard.jsx:22`, and
  fast-refresh export warnings.
- **L5.** There's no self-serve account deletion or data export; it is email-only. That's legally
  acceptable, but it doesn't scale.
- **L6.** When a physio is banned, their linked patients stay linked to a hidden physio and get no
  notice.
- **L7.** A rejected payment is deleted without a note, so the physio isn't told why.

---

## 5. Strengths worth keeping
- **Strict validation:** server-side checks on every route, so the browser is never trusted for
  totals, prices or ownership.
- **Real file-type checks:** magic-byte checks on documents, photos and videos; R2 keys are random
  and contain no personal data.
- **Careful authentication:** timing-safe login, a reset flow that doesn't reveal accounts, token
  cut-off after a password change, and admin tokens tied to the hash version.
- **Patient safety:** clinical clearance and stop criteria are mandatory, and incidents and pain are
  flagged first.
- **Privacy by design:** pose tracking runs on the device, and the policy pages are detailed and
  translated.
- **Test coverage:** 121 passing tests across pricing, directory, mail text, storage, auth and routes.

## 6. Recommended next steps (in order)
1. ~~Restore the SPA rewrite (H1)~~ Done: Vercel handles it and the Netlify references are gone.
2. Align policy text and code (H2), then publish the new Terms (in `TERMS_AND_CONDITIONS.md`) in all
   8 languages.
3. Gate plan upgrades on payment (H3) and fix the two-reviewer rule (M1).
4. Add `helmet` and a CSP, and sandbox document downloads (M2).
5. Validate sessions against the assigned plan (M3).
6. Code-split the bundle (M5) and clear the lint warnings (L4).
