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
