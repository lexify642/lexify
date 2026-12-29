-- LEXIFYI 0014 — reminders and notifications.
--
-- What it adds:
--   notifications        one row per alert for one person (hearing tomorrow, hearing today, task due,
--                        appointment, matter reminder, cause-list listing). In-app bell + browser push.
--   push_subscriptions   browser / phone push endpoints for each person (Web Push).
--   notification_prefs   each person's choice of alerts.
--   app_settings         small key/value store; holds the public Web Push (VAPID) key.
--   lx_generate_due_notifications()  creates the due alerts; run every 5 minutes by pg_cron.
--   A pg_cron job that also calls the "send-push" Edge Function every 5 minutes.
--
-- Times are India time (Asia/Kolkata):
--   hearing / appointment / task due tomorrow -> alert from 6:00 pm the evening before
--   hearing / appointment / task due today    -> alert from 7:00 am that morning
--   matter-note reminders                     -> alert from 8:00 am on the due date
-- Each alert is created once (ref_key is unique), so running the job again never duplicates.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  url text,
  matter_id uuid references public.matters (id) on delete cascade,
  ref_key text not null unique,
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_sent_at timestamptz,
  push_error text
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_push_idx on public.notifications (due_at) where push_sent_at is null;

alter table public.notifications enable row level security;
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications for select using (user_id = auth.uid());
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications for delete using (user_id = auth.uid());
-- Staff may create an alert for themselves or a colleague (e.g. "listing found in today's cause list").
drop policy if exists "notifications_insert_staff" on public.notifications;
create policy "notifications_insert_staff" on public.notifications for insert with check (public.is_active_staff());

-- -----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  failed_count integer not null default 0
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own" on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- -----------------------------------------------------------------------------
create table if not exists public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  hearing_evening boolean not null default true,
  hearing_morning boolean not null default true,
  tasks boolean not null default true,
  appointments boolean not null default true,
  matter_reminders boolean not null default true,
  push boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
drop policy if exists "notification_prefs_own" on public.notification_prefs;
create policy "notification_prefs_own" on public.notification_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- -----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
drop policy if exists "app_settings_read_public_keys" on public.app_settings;
-- Only keys that are meant to be public can be read by staff (the VAPID *public* key).
create policy "app_settings_read_public_keys" on public.app_settings for select using (public.is_active_staff() and key like 'public.%');

-- -----------------------------------------------------------------------------
-- Who gets an alert about a matter: the assigned advocate; else whoever created it;
-- else every active admin / senior advocate.
create or replace function public.lx_matter_recipients(p_matter uuid)
returns table (uid uuid) language sql stable security definer set search_path = public as $$
  with m as (select assigned_advocate_id, created_by from public.matters where id = p_matter),
       direct as (
         select p.id from public.profiles p, m where p.is_active and p.id = coalesce(m.assigned_advocate_id, m.created_by)
       )
  select id from direct
  union
  select p.id from public.profiles p
   where p.is_active and p.role in ('admin', 'senior_advocate') and not exists (select 1 from direct);
$$;

-- People named on a task / appointment (denormalised name) -> profile; else its creator.
create or replace function public.lx_named_recipients(p_name text, p_created_by uuid)
returns table (uid uuid) language sql stable security definer set search_path = public as $$
  with named as (
    select p.id from public.profiles p
     where p.is_active and p_name is not null and length(trim(p_name)) > 0
       and lower(trim(p.full_name)) = lower(trim(p_name))
  )
  select id from named
  union
  select p.id from public.profiles p
   where p.is_active and p.id = p_created_by and not exists (select 1 from named);
$$;

create or replace function public.lx_pref(p_user uuid, p_kind text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p_kind
             when 'hearing_evening' then hearing_evening
             when 'hearing_morning' then hearing_morning
             when 'tasks' then tasks
             when 'appointments' then appointments
             when 'matter_reminders' then matter_reminders
             else true end
      from public.notification_prefs where user_id = p_user), true);
$$;

create or replace function public.lx_generate_due_notifications()
returns integer language plpgsql security definer set search_path = public as $$
declare
  now_ist timestamp := (now() at time zone 'Asia/Kolkata');
  today date := (now() at time zone 'Asia/Kolkata')::date;
  total integer := 0;
  c integer;
begin
  -- ---------------------------------------------------------------- hearings
  if now_ist::time >= time '18:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'hearing_tomorrow',
           'Hearing tomorrow: ' || m.display_no,
           concat_ws(' · ', left(m.parties, 120), nullif(m.court, ''), case when coalesce(m.room, '') <> '' then 'Court ' || m.room end,
                     nullif(m.hearing_time, ''), nullif(m.stage, '')),
           '/cases/' || m.display_no, m.id,
           'hearing-eve:' || m.id || ':' || m.hearing_date || ':' || r.uid
      from public.matters m
      cross join lateral public.lx_matter_recipients(m.id) r
     where m.hearing_date = today + 1 and public.lx_pref(r.uid, 'hearing_evening')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;
  if now_ist::time >= time '07:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'hearing_today',
           'Hearing today: ' || m.display_no,
           concat_ws(' · ', left(m.parties, 120), nullif(m.court, ''), case when coalesce(m.room, '') <> '' then 'Court ' || m.room end,
                     nullif(m.hearing_time, ''), nullif(m.stage, '')),
           '/cases/' || m.display_no, m.id,
           'hearing-day:' || m.id || ':' || m.hearing_date || ':' || r.uid
      from public.matters m
      cross join lateral public.lx_matter_recipients(m.id) r
     where m.hearing_date = today and public.lx_pref(r.uid, 'hearing_morning')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- ---------------------------------------------------------------- tasks
  if now_ist::time >= time '18:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'task_due_tomorrow', 'Task due tomorrow: ' || left(t.title, 120),
           concat_ws(' · ', nullif(t.priority, ''), nullif(t.due_time, ''), nullif(t.client_name, '')),
           '/tasks/' || t.id, t.matter_id, 'task-eve:' || t.id || ':' || t.due_date || ':' || r.uid
      from public.tasks t
      cross join lateral public.lx_named_recipients(t.assigned_to_name, t.created_by) r
     where t.due_date = today + 1 and t.status not in ('Completed', 'Cancelled') and public.lx_pref(r.uid, 'tasks')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;
  if now_ist::time >= time '07:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'task_due_today', 'Task due today: ' || left(t.title, 120),
           concat_ws(' · ', nullif(t.priority, ''), nullif(t.due_time, ''), nullif(t.client_name, '')),
           '/tasks/' || t.id, t.matter_id, 'task-day:' || t.id || ':' || t.due_date || ':' || r.uid
      from public.tasks t
      cross join lateral public.lx_named_recipients(t.assigned_to_name, t.created_by) r
     where t.due_date = today and t.status not in ('Completed', 'Cancelled') and public.lx_pref(r.uid, 'tasks')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- ---------------------------------------------------------------- appointments
  if now_ist::time >= time '18:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'appointment_tomorrow', 'Tomorrow: ' || left(a.title, 120),
           concat_ws(' · ', nullif(a.event_type, ''), nullif(a.event_time, ''), nullif(a.location, ''), nullif(a.client_name, '')),
           '/appointments/' || a.id, a.matter_id, 'appt-eve:' || a.id || ':' || a.event_date || ':' || r.uid
      from public.appointments a
      cross join lateral public.lx_named_recipients(a.assigned_to_name, a.created_by) r
     where a.event_date = today + 1 and coalesce(a.status, 'Scheduled') = 'Scheduled' and public.lx_pref(r.uid, 'appointments')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;
  if now_ist::time >= time '07:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'appointment_today', 'Today: ' || left(a.title, 120),
           concat_ws(' · ', nullif(a.event_type, ''), nullif(a.event_time, ''), nullif(a.location, ''), nullif(a.client_name, '')),
           '/appointments/' || a.id, a.matter_id, 'appt-day:' || a.id || ':' || a.event_date || ':' || r.uid
      from public.appointments a
      cross join lateral public.lx_named_recipients(a.assigned_to_name, a.created_by) r
     where a.event_date = today and coalesce(a.status, 'Scheduled') = 'Scheduled' and public.lx_pref(r.uid, 'appointments')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- ---------------------------------------------------------------- matter-note reminders
  if now_ist::time >= time '08:00' then
    insert into public.notifications (user_id, kind, title, body, url, matter_id, ref_key)
    select r.uid, 'matter_reminder', 'Reminder: ' || m.display_no, left(n.text, 300),
           '/cases/' || m.display_no, m.id, 'note:' || n.id || ':' || n.due_date || ':' || r.uid
      from public.matter_notes n
      join public.matters m on m.id = n.matter_id
      cross join lateral (
        select p.id as uid from public.profiles p where p.is_active and p.id = n.created_by
        union
        select x.uid from public.lx_matter_recipients(m.id) x where n.created_by is null
      ) r
     where n.is_reminder and not n.completed and n.due_date is not null and n.due_date <= today and n.due_date >= today - 1
       and public.lx_pref(r.uid, 'matter_reminders')
    on conflict (ref_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- keep the table small: read alerts older than 60 days go
  delete from public.notifications where read_at is not null and created_at < now() - interval '60 days';
  return total;
end;
$$;

revoke all on function public.lx_generate_due_notifications() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Push sender support. The Edge Function "send-push" runs with the service role and calls these.
-- A random token proves that a call to the Edge Function came from this database's cron job.
create or replace function public.lx_cron_token()
returns text language plpgsql security definer set search_path = public, vault as $$
declare t text;
begin
  select decrypted_secret into t from vault.decrypted_secrets where name = 'lx_cron_token';
  if t is null then
    t := encode(extensions.gen_random_bytes(32), 'hex');
    perform vault.create_secret(t, 'lx_cron_token', 'Lexifyi: token the cron job sends to the send-push Edge Function');
  end if;
  return t;
end;
$$;
revoke all on function public.lx_cron_token() from public, anon, authenticated;

create or replace function public.lx_check_cron_token(p_token text)
returns boolean language sql stable security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'lx_cron_token' and decrypted_secret = p_token);
$$;
revoke all on function public.lx_check_cron_token(text) from public, anon, authenticated;

-- VAPID key pair: created by the Edge Function on first run; the private key stays in Vault.
create or replace function public.lx_get_vapid()
returns table (public_key text, private_key text) language sql stable security definer set search_path = public, vault as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'lx_vapid_public'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'lx_vapid_private');
$$;
revoke all on function public.lx_get_vapid() from public, anon, authenticated;

create or replace function public.lx_save_vapid(p_public text, p_private text)
returns void language plpgsql security definer set search_path = public, vault as $$
begin
  if exists (select 1 from vault.secrets where name = 'lx_vapid_private') then return; end if;
  perform vault.create_secret(p_public, 'lx_vapid_public', 'Lexifyi Web Push public key');
  perform vault.create_secret(p_private, 'lx_vapid_private', 'Lexifyi Web Push private key');
  insert into public.app_settings (key, value) values ('public.vapid_public_key', p_public)
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;
revoke all on function public.lx_save_vapid(text, text) from public, anon, authenticated;

grant execute on function public.lx_check_cron_token(text) to service_role;
grant execute on function public.lx_get_vapid() to service_role;
grant execute on function public.lx_save_vapid(text, text) to service_role;
grant execute on function public.lx_generate_due_notifications() to service_role;

-- -----------------------------------------------------------------------------
-- Schedule: every 5 minutes create due alerts, then ask the Edge Function to push them.
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('lexifyi-notifications', 'lexifyi-push');
exception when others then null;
end $$;

select cron.schedule('lexifyi-notifications', '*/5 * * * *', $$select public.lx_generate_due_notifications();$$);

-- The project URL is filled in by the deploy step (see docs/reminders-and-cause-lists.md).
create or replace function public.lx_call_send_push()
returns void language plpgsql security definer set search_path = public as $$
declare base text;
begin
  select value into base from public.app_settings where key = 'project_url';
  if base is null then return; end if;
  perform net.http_post(
    url := base || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-lexifyi-cron', public.lx_cron_token()),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke all on function public.lx_call_send_push() from public, anon, authenticated;

select cron.schedule('lexifyi-push', '1-59/5 * * * *', $$select public.lx_call_send_push();$$);
