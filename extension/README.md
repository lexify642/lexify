# Lexifyi Filing Assistant (browser extension)

Chrome / Edge (Manifest V3) side panel that fills court e-filing portal forms from a Lexifyi matter and places the Filing Pack PDFs into the portal's upload fields. **The advocate logs in, checks, verifies, e-signs, pays and clicks Final Submit personally.**

Full guide: `../docs/efiling-assistant.md`.

## Install (development / small firm)

1. `chrome://extensions` (Edge: `edge://extensions`) → enable **Developer mode**.
2. **Load unpacked** → select this `extension` folder.
3. Pin the icon; click it to open the side panel.
4. Pair: Lexifyi → E-Filing → Extension → *Make a pairing code*; enter the Lexifyi address and code in the side panel.

Extension ID (fixed by `"key"` in `manifest.json`): `ehdjkjbneaelhlnoeiikmplkaeifcplj`. For a Chrome Web Store (unlisted) release, remove `"key"` before uploading; the store assigns its own ID — add it to `EXTENSION_ALLOWED_ORIGINS` if you use that setting.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Permissions: `sidePanel`, `storage`; host `*.supabase.co` (signed PDF links). Content scripts only on `https://efiling.ecourts.gov.in/*` and the local practice portal. |
| `background.js` | Makes the toolbar icon open the side panel. No network, no state. |
| `config.js` | Recognised portal origins → Lexifyi portal keys. |
| `guard.js` | Safety rules: credential-page detection, never-fill fields, forbidden action words. |
| `mapping-core.js` | Pure helpers: key resolution, date formats, option matching, page detection, e-filing number suggestion. |
| `content.js` | Runs on portal pages: describe page, fill fields, attach file, read status/defects/ack text, teach-mode picker. **Contains no click/submit code.** |
| `sidepanel.*` | The side panel UI (vanilla JS, no remote code, text-only rendering). |
| `builtin-mappings.js` | Mappings for the synthetic practice portal only. |

## Title search: Maharashtra land records and IGR (v1.1.0)

Files: `landrecords.js` (runs on the land-record / IGR portals, only in tabs opened from a Lexifyi title
search), `lexifyi-bridge.js` (runs on the Lexifyi site and relays the page's *open portal* requests),
and the `lex-ts:*` handlers in `background.js`. Portal hosts are listed in `config.js → landPortals`.

Flow: Lexifyi title search → *Get 7/12 with Lexifyi* → the extension opens the portal and selects
division / district / taluka / village (English or Marathi names) and types the survey number → the
advocate enters the CAPTCHA, logs in and pays → the downloaded PDF (or *Send this page to Lexifyi*) goes
to `POST /api/ext/v1/title-docs` → the title search picks it up and reads it.

The field matching is by label and option text, because the portals change their markup. If a portal
changes, adjust the matchers in `landrecords.js`; the advocate can always fill the form by hand and drop
the PDF in. Updating to 1.1.0 asks for the new *downloads* permission and the portal sites.

## Adding another portal

Add its origin to `config.js` → `LEX_CONFIG.portals`, to `manifest.json` → `content_scripts.matches`, and a profile to `lib/efiling/portals.js`. Then teach its pages with **Teach this page**.

## Releasing a new version

Bump `"version"` in `manifest.json`. To force everyone to update, raise `MIN_EXTENSION_VERSION` in `lib/efiling/tokens.js` — older extensions then get HTTP 426 with an “update” message.
