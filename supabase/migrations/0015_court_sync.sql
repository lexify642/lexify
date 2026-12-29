-- LEXIFYI 0015 — court data sync through a licensed provider (eCourtsIndia API). Needs 0014.
--
-- Two automatic jobs, both run by the Edge Function "court-sync":
--   * Tomorrow's listing  (every evening 7:30 pm India time)
--       all tracked CNRs -> provider "cause list check by CNR" in batches of 100 -> court_listings.
--       A listing for tomorrow -> matter's next date / court room updated + alert "Listed tomorrow at item N".
--   * Case status         (every evening 9:00 pm India time)
--       only matters that NEED a check: hearing date has passed, or no check for 7 days, or never checked
--       -> provider "case by CNR" -> court_case_status. New next date / stage -> matter updated + alert.
-- A matter is tracked when it has a CNR (case details -> CNR Number) and its stage is not disposed.
-- Spending is capped per month (app_settings 'court.monthly_budget_paise', default Rs 2,000);
-- when the cap is reached the jobs stop until next month. Each call is logged in court_api_calls.
-- The provider key is an Edge Function secret (ECOURTSINDIA_TOKEN) - never stored in a table.

create table if not exists public.court_listings (
  id uuid primary key default gen_random_uuid(),
  matter_id uuid not null references public.matters (id) on delete cascade,
  cnr text not null,
  list_date date not null,
  listing_no text,
  court_no text,
  court_name text,
  judge text,
  list_type text,
  source text not null default 'ecourtsindia',
  raw jsonb,
  found_at timestamptz not null default now(),
  unique (matter_id, list_date, listing_no)
);
create index if not exists court_listings_date_idx on public.court_listings (list_date);
alter table public.court_listings enable row level security;
drop policy if exists "court_listings_staff_read" on public.court_listings;
create policy "court_listings_staff_read" on public.court_listings for select using (public.is_active_staff());

create table if not exists public.court_case_status (
  matter_id uuid primary key references public.matters (id) on delete cascade,
  cnr text not null,
  case_status text,
  next_hearing_date date,
  last_hearing_date date,
  purpose text,
  court_no text,
  court_name text,
  judges text,
  case_number text,
  provider_modified_at timestamptz,
  checked_at timestamptz not null default now(),
  refresh_requested_at timestamptz,
  last_error text,
  raw jsonb
);
alter table public.court_case_status enable row level security;
drop policy if exists "court_case_status_staff_read" on public.court_case_status;
create policy "court_case_status_staff_read" on public.court_case_status for select using (public.is_active_staff());

create table if not exists public.court_api_calls (
  id bigserial primary key,
  called_at timestamptz not null default now(),
  endpoint text not null,
  units integer not null default 1,
  cost_paise integer not null default 0,
  ok boolean not null default true,
  note text,
  called_by uuid references public.profiles (id) on delete set null
);
create index if not exists court_api_calls_month_idx on public.court_api_calls (called_at);
alter table public.court_api_calls enable row level security;
drop policy if exists "court_api_calls_admin_read" on public.court_api_calls;
create policy "court_api_calls_admin_read" on public.court_api_calls for select using (public.is_admin());

-- Settings (admin only can change through the app's API; values here are defaults).
insert into public.app_settings (key, value) values
  ('court.enabled', 'false'),
  ('court.monthly_budget_paise', '200000'),
  ('court.auto_update_matters', 'true')
on conflict (key) do nothing;

-- Matters with a usable CNR that are still running.
create or replace view public.lx_tracked_matters as
  select m.id, m.display_no, m.parties, m.hearing_date, m.room, m.stage, m.court,
         upper(regexp_replace(coalesce(m.case_details ->> 'cnrNumber', m.case_details ->> 'cnr', ''), '[^A-Za-z0-9]', '', 'g')) as cnr
    from public.matters m
   where upper(regexp_replace(coalesce(m.case_details ->> 'cnrNumber', m.case_details ->> 'cnr', ''), '[^A-Za-z0-9]', '', 'g')) ~ '^[A-Z]{4}[0-9]{12}$'
     and coalesce(m.stage, '') !~* '(dispos|decided|closed|withdrawn|dismissed|allowed finally)';
revoke all on public.lx_tracked_matters from anon, authenticated;
grant select on public.lx_tracked_matters to service_role;

create or replace function public.lx_court_month_spend()
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(cost_paise), 0)::int from public.court_api_calls
   where called_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
$$;
grant execute on function public.lx_court_month_spend() to service_role, authenticated;

create or replace function public.lx_call_court_sync(p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare base text; enabled text;
begin
  select value into base from public.app_settings where key = 'project_url';
  select value into enabled from public.app_settings where key = 'court.enabled';
  if base is null or coalesce(enabled, 'false') <> 'true' then return; end if;
  perform net.http_post(
    url := base || '/functions/v1/court-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-lexifyi-cron', public.lx_cron_token()),
    body := jsonb_build_object('action', p_action),
    timeout_milliseconds := 120000
  );
end;
$$;
revoke all on function public.lx_call_court_sync(text) from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('lexifyi-court-listings', 'lexifyi-court-status');
exception when others then null;
end $$;
-- pg_cron runs in UTC: 14:00 UTC = 7:30 pm IST, 15:30 UTC = 9:00 pm IST.
select cron.schedule('lexifyi-court-listings', '0 14 * * *', $$select public.lx_call_court_sync('listings');$$);
select cron.schedule('lexifyi-court-status', '30 15 * * *', $$select public.lx_call_court_sync('status');$$);
