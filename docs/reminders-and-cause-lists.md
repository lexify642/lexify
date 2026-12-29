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

# Court data: case status and tomorrow's listing (eCourtsIndia API)

**Page:** sidebar → Practice → **Court Updates**. Works for matters whose case details have a 16-character **CNR Number**.

| Job | When (India time) | What it calls | Cost (pay-as-you-go) |
|---|---|---|---|
| Tomorrow's listing | every day 7:30 pm | `POST /api/partner/causelist/cnr/batch` - all tracked CNRs, 100 per call | ₹0.30 per CNR |
| Case status | every day 9:00 pm | `GET /api/partner/case/{cnr}` - only matters whose hearing date has passed, not checked for 7 days, or never checked | ₹1.50 per case |
| Stale record | with the status job | `POST /api/partner/case/{cnr}/refresh` when the court record still shows the old date after a hearing (at most once in 2 days) | ₹0.15 |
| Check / Live (button) | on demand | case by CNR; "Live" refreshes first | ₹1.50 / ₹1.65 |

Results:
- `court_listings` - each listing found (date, item, court no., judge, list type). Listing for tomorrow → alert "Listed tomorrow: … - item N".
- `court_case_status` - latest court record per matter (status, next / last date, purpose, court, judges).
- If **Update matters automatically** is on, the matter's next date, stage and court room are updated and the
  matter's activity line says where it came from. If off, only alerts are sent.
- New next date → alert "Next date …". Court record shows disposed → alert (stage is not changed).

Budget: `app_settings.court.monthly_budget_paise` (default ₹2,000). Each call is logged in `court_api_calls`;
when the month's total would pass the limit, the jobs stop until the next month. Admins see spend and the last calls.

Example sizes: 300 tracked matters → listing check ≈ ₹90 a day (≈ ₹2,700 a month); status checks ≈ 300 × ₹1.50 a week
(≈ ₹1,950 a month) plus the post-hearing checks.

## Setup
1. Apply `supabase/migrations/0015_court_sync.sql` (after 0014).
2. Deploy `supabase/functions/court-sync` with **verify JWT off** (it checks the cron token or the user's sign-in itself).
3. Supabase → Edge Functions → Secrets → add **ECOURTSINDIA_TOKEN** = your `eci_live_…` key. Never paste it anywhere else.
4. Court Updates → Settings (admin): set the monthly limit, switch court data **on**.
5. First run: Settings → "Run listing check now" and "Run status check now", or wait for the evening.
