# Reminders, alerts and cause lists

## What the advocate sees
- **Bell in the top bar** (every page): alerts for the signed-in person, unread count, "mark all read",
  and **Alert settings** (which alerts, and phone/browser alerts on or off).
- **"Turn on"** in the bell: phone / computer notifications through Web Push, even when Lexifyi is closed.
  On iPhone, Web Push works only after "Add to Home Screen".
- **Cause List** page (sidebar → Practice → Cause List): upload a cause list PDF, see which matters are listed,
  item number, court and page; **Set next date** updates the matter and adds an alert; **Highlighted PDF**
  downloads the same list with the items marked (yellow = sure, orange = please check).
  The PDF is read in the browser and never uploaded.

## Alerts and their times (India time)
| Alert | When | Who gets it |
|---|---|---|
| Hearing tomorrow | from 6:00 pm the day before | matter's assigned advocate; else its creator; else admins / senior advocates |
| Hearing today | from 7:00 am | same |
| Task due tomorrow / today | 6:00 pm before / 7:00 am | person named on the task (matched by full name); else its creator |
| Appointment tomorrow / today | 6:00 pm before / 7:00 am | person named on the appointment; else its creator |
| Matter reminder (note marked as reminder) | from 8:00 am on the due date | note's author |
| Cause list listing | when "Set next date" is pressed | the person who pressed it |

Each alert is made once (`notifications.ref_key` is unique).

## How it runs (all inside Supabase)
1. `pg_cron` job **lexifyi-notifications** (every 5 min) → `lx_generate_due_notifications()` creates due alerts.
2. `pg_cron` job **lexifyi-push** (every 5 min) → `lx_call_send_push()` → `pg_net` POST to the Edge Function
   **send-push** with a token kept in Vault (`lx_cron_token`).
3. **send-push** (service role) checks the token, creates the Web Push key pair on first run
   (private key in Vault `lx_vapid_private`, public key in `app_settings.public.vapid_public_key`),
   sends due alerts to every subscribed device, removes dead subscriptions.

## Deploy steps
1. Apply `supabase/migrations/0014_reminders_notifications.sql`.
2. Deploy `supabase/functions/send-push` with **verify JWT off** (it checks its own token).
3. `insert into public.app_settings(key, value) values ('project_url', 'https://<project-ref>.supabase.co');`
4. Call the function once (or wait 5 minutes) so it creates the push keys.

## Tables
`notifications`, `push_subscriptions`, `notification_prefs`, `app_settings` — all with RLS: each person sees only their own
alerts, devices and settings; `app_settings` exposes only keys starting `public.`.

## Tests
`npm run test:causelist` — case-number normalisation, CNR, item splitting, matching.

---

# Court data: case status, history, orders and tomorrow's listing (eCourtsIndia API)

**Page:** sidebar → Practice → **Court Updates**.

## One shared copy per CNR
Court data is public, so Lexifyi keeps **one saved copy per CNR** (`court_cases`, `court_case_hearings`,
`court_case_orders`, `court_listings`). Every matter and every search with that CNR reads the same copy.
**Searching, opening and checking a case any number of times costs nothing.** A provider call happens only when:

| When | Call | Counts as |
|---|---|---|
| Evening, tracked CNR that needs it | case by CNR / cause-list check | automatic (monthly limit only) |
| Someone searches a CNR Lexifyi has never fetched | case by CNR, saved for everyone | 1 manual check |
| Refresh on a copy older than **court.fresh_hours** (default 24 h) | case by CNR | 1 manual check |
| Live (provider fetches from the court first) - once per CNR per day | refresh + case | 1 manual check |
| Order PDF - downloaded once into Storage, then shared | order download | price set in settings |

Nothing is fetched twice within the fresh time: a case searched at 5 pm is skipped by the evening job.
A CNR tracked by several matters (or, later, several firms) is fetched once.

## Evening jobs (India time)
| Job | When | Which CNRs | Cost (pay-as-you-go) |
|---|---|---|---|
| Listings | 7:30 pm | tracked CNRs whose next date is within 7 days or unknown, plus all tracked CNRs once a week | ₹0.30 per CNR, 100 per call |
| Status | 9:00 pm | never fetched, hearing date passed since the last fetch, or 7 days old; skips anything fetched within the fresh time | ₹1.50 per CNR |
| Stale record | with status | court record still shows the old date after a hearing → provider refresh, at most once in 2 days | ₹0.15 |

A **tracked** CNR = a matter whose case details have a 16-character CNR Number and whose stage is not disposed.

## What is saved for each CNR
- status, next / last date, purpose, court no., judges, case / filing / registration numbers and dates, parties, acts;
- **every hearing**: date, judge, purpose, the court's note for that date ("business"), next date given;
- **orders and judgments**: date, title, full text (searchable), PDF on request;
- coming cause-list listings: date, item, court no., judge, list type.
The court's note and orders exist only if the court entered / uploaded them.

## Matters and alerts
If **Update matters automatically** is on, each matter with the CNR gets the new next date, stage and court room
(its activity line says where it came from). Alerts: listed tomorrow / listed on a date, new next date, court record shows disposed.

## Limits and settings (Court Updates → Settings, admin)
`court.enabled`, `court.monthly_budget_paise` (default ₹2,000), `court.auto_update_matters`, `court.fresh_hours` (24),
`court.manual_checks_per_month` (100), `court.cost.*` (prices used for the limit). Every call is logged in `court_api_calls`.

**Note:** Lexifyi's database holds one firm today, so limits and settings apply to the whole installation. Per-firm
separation (firm id on every table, per-firm limits and billing) is a separate change; the shared copy is already keyed
by CNR only, so it stays shared across firms.

## Setup
1. Apply `supabase/migrations/0015_court_sync.sql` (after 0014).
2. Deploy `supabase/functions/court-sync` with **verify JWT off** (it checks the cron token or the user's sign-in itself).
3. Supabase → Edge Functions → Secrets → **ECOURTSINDIA_TOKEN** = your `eci_live_…` key.
4. Court Updates → Settings: set the limits, switch court data **on**.
5. Admin check of the response format: call the function with `{"action":"probe","cnr":"<a real CNR>"}`.
