-- 0013 — Title Search: LGD place directory + documents captured from land-record portals.
-- Safe to re-run (only creates objects that do not exist; policies are dropped and re-created).
--
-- 1. lgd_districts / lgd_subdistricts / lgd_villages
--    Local Government Directory codes (Ministry of Panchayati Raj), published on data.gov.in
--    under the Government Open Data License - India (GODL). Attribution:
--    "Local Government Directory, Ministry of Panchayati Raj, data.gov.in (GODL-India)".
--    Load with `npm run lgd:import -- <villages.csv>` or the Admin Panel (Excel / CSV import).
-- 2. title_search_portal_docs
--    A 7/12, 8A, property card, ferfar or Index-II the advocate downloaded (or viewed) on the
--    official portal with the Lexifyi Filing Assistant extension. The advocate logs in, solves the
--    CAPTCHA and pays on the portal personally; the extension only fills the location fields and
--    hands the downloaded file back to the title search that asked for it.

create table if not exists public.lgd_districts (
  district_code integer primary key,
  district_name text not null,
  district_name_local text,
  state_code integer not null,
  state_name text not null,
  updated_at timestamptz not null default now()
);
create index if not exists lgd_districts_state_idx on public.lgd_districts (state_code, district_name);

create table if not exists public.lgd_subdistricts (
  subdistrict_code integer primary key,
  subdistrict_name text not null,
  subdistrict_name_local text,
  district_code integer not null references public.lgd_districts (district_code) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists lgd_subdistricts_district_idx on public.lgd_subdistricts (district_code, subdistrict_name);

create table if not exists public.lgd_villages (
  village_code integer primary key,
  village_name text not null,
  village_name_local text,
  subdistrict_code integer not null references public.lgd_subdistricts (subdistrict_code) on delete cascade,
  district_code integer not null,
  census2011_code text,
  pincode text,
  updated_at timestamptz not null default now()
);
create index if not exists lgd_villages_subdistrict_idx on public.lgd_villages (subdistrict_code, village_name);
create index if not exists lgd_villages_name_idx on public.lgd_villages (lower(village_name));

alter table public.lgd_districts enable row level security;
alter table public.lgd_subdistricts enable row level security;
alter table public.lgd_villages enable row level security;

drop policy if exists "lgd_districts_select_staff" on public.lgd_districts;
create policy "lgd_districts_select_staff" on public.lgd_districts for select using (public.is_active_staff());
drop policy if exists "lgd_districts_write_admin" on public.lgd_districts;
create policy "lgd_districts_write_admin" on public.lgd_districts for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lgd_subdistricts_select_staff" on public.lgd_subdistricts;
create policy "lgd_subdistricts_select_staff" on public.lgd_subdistricts for select using (public.is_active_staff());
drop policy if exists "lgd_subdistricts_write_admin" on public.lgd_subdistricts;
create policy "lgd_subdistricts_write_admin" on public.lgd_subdistricts for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lgd_villages_select_staff" on public.lgd_villages;
create policy "lgd_villages_select_staff" on public.lgd_villages for select using (public.is_active_staff());
drop policy if exists "lgd_villages_write_admin" on public.lgd_villages;
create policy "lgd_villages_write_admin" on public.lgd_villages for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.title_search_portal_docs (
  id uuid primary key default gen_random_uuid(),
  -- The title search (browser-side id) that asked the extension for this document.
  search_key text not null check (char_length(search_key) between 6 and 80),
  matter_id uuid references public.matters (id) on delete set null,
  attachment_id uuid references public.attachments (id) on delete set null,
  portal text not null check (portal in ('satbara', 'dsatbara', 'igr_free', 'igr_paid')),
  doc_kind text not null default 'other' check (doc_kind in ('satbara', '8a', 'propertyCard', 'ferfar', 'index2', 'other')),
  capture text not null check (capture in ('download', 'page')),
  file_name text,
  source_url text,
  page_text text,
  received_by uuid references public.profiles (id) on delete set null,
  received_by_name text,
  imported_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists title_search_portal_docs_key_idx on public.title_search_portal_docs (search_key, created_at);
create index if not exists title_search_portal_docs_matter_idx on public.title_search_portal_docs (matter_id);

alter table public.title_search_portal_docs enable row level security;
drop policy if exists "ts_portal_docs_select_staff" on public.title_search_portal_docs;
create policy "ts_portal_docs_select_staff" on public.title_search_portal_docs for select using (public.is_active_staff());
-- Rows are created by /api/ext/v1/title-docs (service role, attributed to the paired user).
drop policy if exists "ts_portal_docs_update_staff" on public.title_search_portal_docs;
create policy "ts_portal_docs_update_staff" on public.title_search_portal_docs for update using (public.is_active_staff());
drop policy if exists "ts_portal_docs_delete_manager" on public.title_search_portal_docs;
create policy "ts_portal_docs_delete_manager" on public.title_search_portal_docs for delete using (public.is_manager());
