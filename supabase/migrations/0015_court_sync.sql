-- LEXIFYI 0015 — court data through a licensed provider (eCourtsIndia API). Needs 0014.
--
-- ONE SHARED COPY PER CNR. Court data is public, so it is stored once per CNR (court_cases, court_case_hearings,
-- court_case_orders, court_listings) and every matter / search with that CNR reads the same copy:
-- searching, opening or checking a case any number of times costs nothing. A provider call is made only when:
--   * the evening job refreshes a TRACKED CNR that needs it (any matter with that CNR, not disposed), or
--   * someone searches a CNR Lexifyi has never fetched (first fetch, saved for everyone), or
--   * someone presses Refresh on a copy older than court.fresh_hours (one manual check), or
--   * someone presses Live (provider fetches from the court first) - at most once per CNR per day.
-- Nothing is fetched twice within court.fresh_hours (default 24): a case searched at 5 pm is skipped that evening.
--
-- Evening jobs (Edge Function court-sync, called by pg_cron):
--   7:30 pm IST  listings: cause-list check by CNR (batches of 100) for tracked CNRs whose next date is within
--                7 days or unknown, plus every tracked CNR once a week.
--   9:00 pm IST  status:   case by CNR for tracked CNRs never fetched, hearing date passed since the last fetch,
--                or not fetched for 7 days. Stale court record after a hearing -> provider refresh (once in 2 days).
-- Matters with the CNR are updated (next date, stage, court room) if court.auto_update_matters, and alerts are sent.
-- Spending: monthly limit court.monthly_budget_paise; manual checks per month court.manual_checks_per_month.
-- The provider key is the Edge Function secret ECOURTSINDIA_TOKEN - never stored in a table.

-- ---------------------------------------------------------------- shared court copy
create table if not exists public.court_cases (
  cnr text primary key check (cnr ~ '^[A-Z]{4}[0-9]{12}$'),
  case_status text,
  next_hearing_date date,
  last_hearing_date date,
  purpose text,
  court_no text,
  court_name text,
  judges text,
  case_number text,
  case_type text,
  filing_number text,
  filing_date date,
  registration_number text,
  registration_date date,
  petitioners text,
  respondents text,
  acts text,
  provider_modified_at timestamptz,
  fetched_at timestamptz,
  fetched_how text,                       -- evening | search | refresh | live
  live_refreshed_on date,
  refresh_requested_at timestamptz,
  listing_checked_at timestamptz,
  last_error text,
  data jsonb                              -- provider's case record without order texts
);
alter table public.court_cases enable row level security;
drop policy if exists "court_cases_staff_read" on public.court_cases;
create policy "court_cases_staff_read" on public.court_cases for select using (public.is_active_staff());

-- One row per hearing date: the court's note ("business"), purpose, judge, next date.
create table if not exists public.court_case_hearings (
  cnr text not null references public.court_cases (cnr) on delete cascade,
  hearing_date date not null,
  judge text,
  purpose text,
  business text,
  next_date date,
  primary key (cnr, hearing_date)
);
alter table public.court_case_hearings enable row level security;
drop policy if exists "court_case_hearings_staff_read" on public.court_case_hearings;
create policy "court_case_hearings_staff_read" on public.court_case_hearings for select using (public.is_active_staff());

-- Orders and judgments: text kept here (searchable); the PDF is downloaded once on request into Storage.
create table if not exists public.court_case_orders (
  cnr text not null references public.court_cases (cnr) on delete cascade,
  order_key text not null,                -- provider file name
  order_date date,
  kind text,                              -- interim | judgment | order
  title text,
  text_md text,
  pdf_path text,                          -- Storage path in bucket court-orders, once downloaded
  fetched_at timestamptz not null default now(),
  primary key (cnr, order_key)
);
alter table public.court_case_orders enable row level security;
drop policy if exists "court_case_orders_staff_read" on public.court_case_orders;
create policy "court_case_orders_staff_read" on public.court_case_orders for select using (public.is_active_staff());

create table if not exists public.court_listings (
  id uuid primary key default gen_random_uuid(),
  cnr text not null,
  list_date date not null,
  listing_no text not null default '',
  court_no text,
  court_name text,
  judge text,
  list_type text,
  raw jsonb,
  found_at timestamptz not null default now(),
  unique (cnr, list_date, listing_no)
);
create index if not exists court_listings_date_idx on public.court_listings (list_date);
alter table public.court_listings enable row level security;
drop policy if exists "court_listings_staff_read" on public.court_listings;
create policy "court_listings_staff_read" on public.court_listings for select using (public.is_active_staff());

-- ---------------------------------------------------------------- usage
create table if not exists public.court_api_calls (
  id bigserial primary key,
  called_at timestamptz not null default now(),
  endpoint text not null,
  cnr text,
  units integer not null default 1,
  cost_paise integer not null default 0,
  ok boolean not null default true,
  manual boolean not null default false,  -- pressed by a person (counts toward the monthly manual allowance)
  note text,
  called_by uuid references public.profiles (id) on delete set null
);
create index if not exists court_api_calls_month_idx on public.court_api_calls (called_at);
alter table public.court_api_calls enable row level security;
drop policy if exists "court_api_calls_admin_read" on public.court_api_calls;
create policy "court_api_calls_admin_read" on public.court_api_calls for select using (public.is_admin());

insert into public.app_settings (key, value) values
  ('court.enabled', 'false'),
  ('court.monthly_budget_paise', '200000'),
  ('court.auto_update_matters', 'true'),
  ('court.fresh_hours', '24'),
  ('court.manual_checks_per_month', '100'),
  ('court.cost.case_paise', '150'),
  ('court.cost.refresh_paise', '15'),
  ('court.cost.listing_paise', '30'),
  ('court.cost.order_pdf_paise', '0')
on conflict (key) do nothing;

-- Private bucket for order PDFs (read through signed links made by the Edge Function).
insert into storage.buckets (id, name, public) values ('court-orders', 'court-orders', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- tracked CNRs (deduplicated)
create or replace function public.lx_norm_cnr(v text) returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(v, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create or replace view public.lx_tracked_matters as
  select m.id, m.display_no, m.parties, m.hearing_date, m.room, m.stage, m.court,
         public.lx_norm_cnr(coalesce(m.case_details ->> 'cnrNumber', m.case_details ->> 'cnr')) as cnr
    from public.matters m
   where public.lx_norm_cnr(coalesce(m.case_details ->> 'cnrNumber', m.case_details ->> 'cnr')) ~ '^[A-Z]{4}[0-9]{12}$'
     and coalesce(m.stage, '') !~* '(dispos|decided|closed|withdrawn|dismissed)';
revoke all on public.lx_tracked_matters from anon, authenticated;
grant select on public.lx_tracked_matters to service_role;

create or replace function public.lx_court_month_spend()
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(cost_paise), 0)::int from public.court_api_calls
   where called_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');
$$;
create or replace function public.lx_court_month_manual()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.court_api_calls
   where manual and ok and called_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');
$$;
grant execute on function public.lx_court_month_spend() to service_role, authenticated;
grant execute on function public.lx_court_month_manual() to service_role, authenticated;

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
    timeout_milliseconds := 300000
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
