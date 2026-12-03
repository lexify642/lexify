# Lexifyi Filing Assistant — Privacy

**Who it is for:** advocates and staff of a law firm that uses Lexifyi, filing cases on court e-filing portals.

**What it does:** copies details the firm prepared in its own Lexifyi workspace into the e-filing portal's forms, places the firm's PDFs into the portal's upload fields, and — when the user asks — reads back the e-filing number, filing statuses and defect lists from the portal into Lexifyi.

## What it never does

- Never sees, stores or transmits portal passwords, CAPTCHAs, OTPs, PINs or e-sign credentials. Pages showing such fields are ignored entirely.
- Never reads cookies or session tokens (it has no `cookies` permission).
- Never clicks Submit, Final Submit, Pay, e-Sign, Verify or Login — the code has no click or submit actions at all.
- Never fills Aadhaar fields, and Lexifyi does not store Aadhaar numbers.
- Never runs on websites other than the configured e-filing portal.
- No analytics, telemetry, advertising or third-party services.

## What is stored, and where

- **In the browser** (`chrome.storage.local`): the Lexifyi address, the device key issued at pairing, the signed-in user's name/email/role, the last chosen matter, and settings. Unpairing deletes the key; it can also be revoked from Lexifyi.
- **In the firm's Lexifyi workspace** (sent only when the user acts): notes that a page was filled or a document attached; the e-filing number the user confirmed; the acknowledgement PDF the user chose to upload; statuses of filings Lexifyi already tracks (matched by e-filing number — other rows on the portal's list never leave the browser); defects the user chose to save; field mappings the user chose to save.

## Data flow

Side panel ⇄ the firm's own Lexifyi server (HTTPS, bearer token). PDFs are downloaded from the firm's private storage through 2-minute signed links and handed to the portal page in the same browser. Nothing is sent to Anthropic, the extension author, or any other party.

Questions: contact your firm's Lexifyi administrator.
