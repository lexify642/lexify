# E-filing Assistant

Prepare a court e-filing in Lexifyi, file it on the portal with the **Lexifyi Filing Assistant** browser extension, and keep tracking it in Lexifyi until the case is registered and a CNR is assigned.

There is no public eCourts e-filing API. Lexifyi never logs in to a court portal, never sees portal passwords, CAPTCHAs or OTPs, and never submits, pays or e-signs anything. The advocate does all of that personally; the extension only fills ordinary form fields, places PDFs in upload fields, and reads back what the advocate asks it to (the e-filing number, statuses, defects).

---

## 1. What was added

| Area | Files |
|---|---|
| Database | `supabase/migrations/0009_efiling.sql` (7 tables, RLS) |
| Server logic | `lib/efiling/*` — portals & statuses, filing pack, checklist, reminders, mapping validator, tokens, extension auth, CORS, data access |
| Web API (cookie session) | `app/api/efiling/**` |
| Extension API (bearer token) | `app/api/ext/v1/**` (added to `PUBLIC_API_PREFIXES` in `middleware.js` — every route authenticates itself) |
| Web UI | `/efiling` (dashboard, extension pairing, portal mappings) and `/cases/[caseNo]/efiling` (Filing Assistant for a matter); `components/efiling/*`; nav item **E-Filing**; **⇪ E-Filing** button on the case page |
| Extension | `extension/` (Manifest V3, Chrome & Edge) |
| Practice portal | `public/efiling-test/portal.html` — a clearly-labelled synthetic portal for trying the whole flow locally |
| Tests | `tests/efiling/*.test.mjs` → `npm run test:efiling` |

Nothing existing was removed or changed in behaviour. The only edits to existing files: one prefix in `middleware.js`, one nav item, one button in `CaseOverview.jsx`, one npm script, `.env.example`, and `docs/database-schema.md`.

## 2. Setting it up

1. **Apply the migration.** Supabase → SQL Editor → paste `supabase/migrations/0009_efiling.sql` → Run. It only creates new tables (safe to re-run).
2. **Server key.** The extension API uses `SUPABASE_SERVICE_ROLE_KEY` (already required for OTP login). Nothing else is required. Optionally set `EXTENSION_ALLOWED_ORIGINS` (see `.env.example`).
3. **Deploy** as usual.
4. **Install the extension** (each advocate, once per browser): `chrome://extensions` (or `edge://extensions`) → Developer mode → **Load unpacked** → choose the `extension` folder. Pin the Lexifyi icon. (For a firm-wide rollout, publish it as an *unlisted* Chrome Web Store item.)
5. **Pair it:** Lexifyi → **E-Filing → Extension → Make a pairing code**. In the side panel enter the Lexifyi address and the code. Devices can be revoked from the same page.

## 3. The flow

**Prepare (Lexifyi)** — open a matter → **⇪ E-Filing** → *Start filing*. Lexifyi copies parties (split from “A vs B”), client contact, court, case details, Acts/sections and the advocate into an editable **filing pack**. Edit names exactly as they should appear on the portal. Add PDFs on **Documents**, choose each one's upload slot and order. The **checklist** blocks “Ready to file” on errors (missing parties/address/state/district, no main document, non-PDF, over the size limit, an Aadhaar-looking number) and warns on the rest.

**File (portal + side panel)** — the advocate logs in to the portal personally (the extension stays silent on any page with a password/OTP/CAPTCHA field). In the side panel they pick the matter, then on each form page click **Fill this page** (party pages: choose which party, fill, click the portal's own *Add*, choose the next). Fields that already have a value are kept unless *Overwrite* is ticked; every touched field is outlined green/amber/red. On the upload page **Attach next** downloads the PDF from Lexifyi storage (2-minute signed link) and places it in the matching upload field, setting the portal's document-type dropdown if it has one; the advocate clicks *Upload*. The advocate checks everything and personally completes OTP, e-sign, payment and **Final Submit**.

**After Final Submit** — the side panel asks *“Did you click Final Submit?”*, suggests the e-filing number it found on the acknowledgement page, and saves it only after the advocate confirms. The acknowledgement PDF (downloaded from the portal) is dropped into the side panel or uploaded on the Lexifyi Tracking tab; it is saved to the matter's documents. The e-filing number is also written to the matter's *Filing Number* field if that is blank.

**Tracking** — whenever anyone opens the portal's filing list with the extension, statuses of filings Lexifyi already tracks are synced (other rows never leave the browser). Wording is mapped to: submitted → pending scrutiny → defective / deficit court fee → re-filed → registered (or rejected / withdrawn). Unrecognised wording is saved as-is without guessing. Statuses can also be recorded by hand. Reminders (dashboard **Needs attention**, and optional Case Diary reminders) cover: stale status checks, missing e-filing number, defects with cure dates, deficit court fee with due date, and registered-without-CNR.

**Defects** — on the portal's defect page the side panel can capture the defect list (the advocate ticks which to save). Fix the documents in Lexifyi, add the corrected PDFs to the pack and mark which defect each cures, then on the portal's re-upload page use **Attach cured documents**. After re-submitting, confirm in the side panel → status *Re-filed*.

**Registered → case tracking** — on **Tracking → Mark registered**, enter the CNR (16 characters), registration number and date. Lexifyi fills the matter's CNR / registration fields and case number **only where they are blank**, and the matter's normal hearing tracking takes over.

## 4. Teaching a portal page (mappings)

Lexifyi does not ship guessed selectors for live court portals. A **mapping** says which Lexifyi value goes into which field on one portal page. They are taught once by the firm and shared:

1. Do a **dummy filing** on the portal up to the page you want to teach.
2. Side panel → **Teach this page** → choose what the page is (e.g. *Petitioner details*).
3. Check the recognition rule (URL fragment + heading text) it suggests.
4. Choose a Lexifyi field, click **Pick it on the page**, click the portal field. Repeat. (Clicks while picking are swallowed — they never press portal buttons. Password/OTP/CAPTCHA/Aadhaar fields cannot be picked.)
5. **Test on this page**, then **Save as draft**. A Senior Advocate/Admin activates it in **E-Filing → Portal mappings** (or uses *Save & activate*). Older versions are kept; activating one retires the previous.

Pages to teach for eCourts: court-selection, petitioner, respondent, case-details, act-section, advocate (if present), upload, acknowledgement, dashboard (status list — CSS selectors for row / e-filing no. / status cells), defect-view, defect-cure. Mappings can also be imported as JSON on the Portal mappings tab. Re-teach a page whenever the portal changes it.

Portal file limits and status wording in `lib/efiling/portals.js` are marked **verify** — confirm them against the live portal.

## 5. Trying it without a court portal

1. `npm run dev` (port 3000) and sign in.
2. Pair the extension with `http://localhost:3000`.
3. Open `http://localhost:3000/efiling-test/portal.html` — a synthetic practice portal (login, court, parties, case, Acts, advocate, upload, fee/submit, acknowledgement, filing list with a “simulate the registry” control, defects, cure). Built-in practice mappings cover all its pages.
4. Create a filing for any matter, add a PDF, then walk through the portal pages with the side panel.

## 6. Security & privacy

- Extension permissions: `sidePanel`, `storage`, host access to `*.supabase.co` (to download pack PDFs from signed links). Content scripts run only on `https://efiling.ecourts.gov.in/*` (and the local practice portal). No `cookies`, `tabs`, `webRequest`, `debugger` or `<all_urls>`.
- The content script contains no click/submit code. It refuses to write to password, OTP, CAPTCHA, PIN or Aadhaar fields and goes silent on any page that shows a credential field.
- Pairing codes: 10 characters, single use, 10 minutes, stored hashed. Device tokens: 256-bit, shown once, stored hashed, revocable; every request re-checks that the owner is an active staff member. Old extension versions get HTTP 426.
- Lexifyi stores only: the filing pack, links to documents, statuses/events, defects, e-filing number, acknowledgement, CNR. Sync sends only rows for e-filing numbers Lexifyi already tracks.
- Firm-wide access like matters; audit-log entries for start/delete/registration/pairing.

## 7. Testing

- `npm run test:efiling` — pack building, checklist, reminders, status mapping, mapping validator, tokens, extension/server rule parity, status-sync logic.
- The extension's DOM behaviour and the side panel were exercised end-to-end against the practice portal in a real Chromium with the extension loaded (fill incl. dependent dropdowns, keep-existing, Aadhaar blocked, file attach with type dropdown, credential pages silent, status sync sending only tracked rows, e-filing number confirmation).
