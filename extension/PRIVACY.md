# Lexifyi Filing Assistant — Privacy

**Who it is for:** advocates and staff of a law firm that uses Lexifyi, filing cases on court e-filing portals.

**What it does:** copies details the firm prepared in its own Lexifyi workspace into the e-filing portal's forms, places the firm's PDFs into the portal's upload fields, and — when the user asks — reads back the e-filing number, filing statuses and defect lists from the portal into Lexifyi.

**Title search (from version 1.1.0):** when the user presses *Get with Lexifyi* in a Lexifyi title search, it opens the official Maharashtra land-record or IGR portal (Bhulekh / Mahabhumi 7/12, 8A and property card; Digital Satbara; IGR free and paid eSearch) and selects the district, taluka and village and types the survey number the user entered. The user enters the CAPTCHA, logs in and pays. When the user downloads a record in that tab, or presses *Send this page to Lexifyi*, that one record is sent to the same title search in the firm's Lexifyi workspace.

## What it never does

- Never sees, stores or transmits portal passwords, CAPTCHAs, OTPs, PINs or e-sign credentials. On e-filing portals, pages showing such fields are ignored entirely. On land-record portals the search page itself carries a CAPTCHA, so the extension fills only the location drop-downs and the survey-number box there, and never reads or types into password, CAPTCHA, OTP or payment fields.
- Never solves or bypasses a CAPTCHA, never logs in and never pays — on any site.
- Never reads cookies or session tokens (it has no `cookies` permission).
- Never clicks Submit, Final Submit, Pay, e-Sign, Verify or Login — the code has no click or submit actions at all.
- Never fills Aadhaar fields, and Lexifyi does not store Aadhaar numbers.
- Never runs on websites other than the configured e-filing portals, the listed Maharashtra land-record / IGR portals, and the firm's own Lexifyi address (where it only answers the Lexifyi page's requests to open a portal). On a land-record portal it acts only in a tab that Lexifyi opened for a title search, for up to 3 hours.
- Never reads the browser's download history beyond the files downloaded in a tab Lexifyi opened for a title search.
- No analytics, telemetry, advertising or third-party services.

## What is stored, and where

- **In the browser** (`chrome.storage.local`): the Lexifyi address, the device key issued at pairing, the signed-in user's name/email/role, the last chosen matter, and settings. Unpairing deletes the key; it can also be revoked from Lexifyi.
- **In the firm's Lexifyi workspace** (sent only when the user acts): notes that a page was filled or a document attached; the e-filing number the user confirmed; the acknowledgement PDF the user chose to upload; statuses of filings Lexifyi already tracks (matched by e-filing number — other rows on the portal's list never leave the browser); defects the user chose to save; field mappings the user chose to save.

- **For title searches** (`chrome.storage.session`, cleared when the browser closes): which tabs were opened for which title search, and the location details to fill. A downloaded record is re-fetched once from the portal's own link in the user's browser session (so it carries the user's portal login, as the download did), checked to be a PDF or image of at most 4 MB, and sent to the firm's Lexifyi workspace, where it is stored with the matter's documents. If it cannot be re-fetched, nothing is sent and Lexifyi asks the user to drop the file in.

## Data flow

Side panel ⇄ the firm's own Lexifyi server (HTTPS, bearer token). PDFs are downloaded from the firm's private storage through 2-minute signed links and handed to the portal page in the same browser. Nothing is sent to Anthropic, the extension author, or any other party.

Questions: contact your firm's Lexifyi administrator.
