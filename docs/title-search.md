# Title Search — Maharashtra land records, IGR and the Title Investigation Report

## What the advocate does

1. **Property** — pick district → taluka → village from the drop-downs (LGD codes are saved with the
   names), then survey / gat / CTS number and owner.
2. **Official searches** — press **Get 7/12 with Lexifyi**, **Get Signed 7/12**, **Get Index-II (free)**
   or **Get Index-II (paid)**. The Lexifyi Filing Assistant extension opens the official portal with the
   location and survey number filled in. The advocate enters the CAPTCHA, logs in and pays on the portal.
3. When the record is downloaded (or **Send this page to Lexifyi** is pressed on the portal), it is saved
   to the matter's documents and appears in **Documents** within a few seconds, already read (OCR +
   parsing). Without the extension, download from the portal and drop the PDF in.
4. **Chain** and **Issues** are built as before.
5. **Report** has three outputs: Title Search Report, Title Certificate, and the **Title Investigation
   Report (15-part)**. The TIR stays marked DRAFT until the advocate ticks the four checks and presses
   *Approve*. Any report can be downloaded as Word, printed, or opened in the Drafting Engine. *Re-word with
   AI* (optional, needs an AI key on the server) rewrites the TIR following the open-source skill, using only
   the confirmed facts.

Lexifyi never logs in to, pays on, solves the CAPTCHA of, or scrapes any government portal. The advocate
does those steps; the extension only fills location fields and passes on the record the advocate chose to
download. IGR and Mahabhumi publish no open licence for their data, so records are kept only as the
advocate's own documents in the matter.

## Setup

1. **Database** — run `supabase/migrations/0013_title_search_lgd_portal_docs.sql` (SQL editor or
   `supabase db push`). It adds `lgd_districts`, `lgd_subdistricts`, `lgd_villages` and
   `title_search_portal_docs`.
2. **Village list** — download the Local Government Directory villages file (CSV) from
   https://www.data.gov.in/resource/local-government-directory-lgd-villages (Government Open Data
   Licence – India; credit "Ministry of Panchayati Raj, LGD"). Then:

   ```
   npm run lgd:import -- path/to/villages.csv            # Maharashtra (state code 27)
   npm run lgd:import -- path/to/villages.csv --state all
   ```

   It needs `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Until the list is
   loaded, the property step shows plain text boxes.
3. **Extension** — install or update the Lexifyi Filing Assistant to 1.1.0 (E-Filing → Extension) and pair
   it. Chrome will ask to allow downloads and the land-record sites.

## Code map

| Piece | File |
|---|---|
| Portal list, divisions, task builder | `lib/titleSearch/portals.js` |
| 15-part Title Investigation Report | `lib/titleSearch/tir.js` |
| Page ⇄ extension messages | `lib/titleSearch/extensionBridge.client.js`, `extension/lexifyi-bridge.js` |
| LGD drop-downs | `components/title-search/LgdPicker.jsx`, `app/api/title-search/lgd` |
| Records from the extension | `app/api/ext/v1/title-docs` → `title_search_portal_docs` + matter attachments |
| Workspace pickup | `app/api/title-search/portal-docs` (GET unimported, PATCH imported) |
| Optional AI wording | `app/api/title-search/tir-ai` (reads `skills/wolfgang-rush/...`) |
| Portal form filling | `extension/landrecords.js` |

## Sources and licences

- Title Investigation Report structure and Maharashtra settings: *indian-property-drafting* by Wolfgang
  Rush (Rushikesh R. Mahajan), MIT — copy in `skills/wolfgang-rush/indian-property-drafting/`.
- India property due-diligence playbook: *property-deep-dive* by Julian Soreavis, MIT — copy in
  `skills/property-deep-dive/`.
- Village / sub-district / district codes: Local Government Directory, Ministry of Panchayati Raj
  (data.gov.in, GODL-India).
- *real-estate-orchestrator* (sharedcontext.ai): no licence or source published, so nothing was copied.

Every legal reference in a generated report must be checked by the advocate before issue.
