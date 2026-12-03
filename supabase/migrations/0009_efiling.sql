-- LEXIFYI — 0009 · E-filing Assistant
--
-- Purely additive. Creates the tables behind the Filing Assistant (web) and
-- the Lexifyi Filing Assistant browser extension:
--
--   efiling_filings          one e-filing attempt for a matter (main case,
--                            later IAs/re-filings get their own row)
--   efiling_documents        the Filing Pack: which attachments go into
--                            which portal upload slot, in which order
--   efiling_status_events    append-only status history (manual, extension
--                            sync-on-visit, system)
--   efiling_defects          scrutiny defects raised by the registry and
--                            how each was cured
--   efiling_mappings         versioned "which Lexifyi field goes into which
--                            portal field" maps, taught by the firm with the
--                            extension's recorder (no invented selectors)
--   extension_devices        paired browser extensions (token stored only as
--                            a SHA-256 hash)
--   extension_pairing_codes  short-lived single-use pairing codes (hash only)
--
-- Does NOT alter any existing table. Access model mirrors the rest of the
-- app: every active staff member works on every matter (firm-wide), deletes
-- are manager-only, mapping activation is manager-only, devices are private
-- to their owner (admins can see/revoke all).
--
-- The extension's own API (/api/ext/v1/*) authenticates with a bearer token
-- and uses the service-role client after re-checking that the token's owner
-- is still an active staff member, so the RLS below governs the web app.
--
-- Nothing here stores portal passwords, OTPs, CAPTCHAs, cookies or e-sign
-- credentials — there are deliberately no columns for them.

-- =============================================================================
-- efiling_filings
-- =============================================================================
create table if not exists public.efiling_filings (
  id uuid primary key default gen_random_uuid(),
  matter_id uuid not null references public.matters (id) on delete cascade,
  title text,                                   -- e.g. "Main suit", "IA for temporary injunction"
  portal text not null default 'ecourts',       -- lib/efiling/portals.js key
  court_establishment text,
  case_type text,
  filing_side text not null default 'petitioner' check (filing_side in ('petitioner', 'respondent')),
  status text not null default 'draft' check (status in (
    'draft', 'ready', 'in_progress', 'submitted', 'pending_scrutiny', 'defective',
    'deficit_court_fee', 'refiled', 'registered', 'rejected', 'withdrawn'
  )),
  -- Everything the portal forms ask for (parties, case details, acts,
  -- advocate) as edited for this filing — never written back to the matter
  -- except through the explicit "registered → update matter" handoff.
  filing_pack jsonb not null default '{}'::jsonb,
  efiling_no text,
  portal_status_label text,                     -- last raw label seen on the portal
  submitted_at timestamptz,
  last_synced_at timestamptz,
  ack_attachment_id uuid references public.attachments (id) on delete set null,
  deficit_fee_amount numeric(12, 2),
  deficit_fee_due date,
  defect_due_date date,
  cnr text,
  registration_no text,
  registered_on date,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists efiling_filings_matter_idx on public.efiling_filings (matter_id);
create index if not exists efiling_filings_status_idx on public.efiling_filings (status);
create unique index if not exists efiling_filings_efiling_no_idx
  on public.efiling_filings (portal, efiling_no) where efiling_no is not null;

alter table public.efiling_filings enable row level security;

drop policy if exists "efiling_filings_select_staff" on public.efiling_filings;
create policy "efiling_filings_select_staff" on public.efiling_filings for select using (public.is_active_staff());
drop policy if exists "efiling_filings_insert_staff" on public.efiling_filings;
create policy "efiling_filings_insert_staff" on public.efiling_filings for insert with check (public.is_active_staff());
drop policy if exists "efiling_filings_update_staff" on public.efiling_filings;
create policy "efiling_filings_update_staff" on public.efiling_filings for update using (public.is_active_staff());
drop policy if exists "efiling_filings_delete_manager" on public.efiling_filings;
create policy "efiling_filings_delete_manager" on public.efiling_filings for delete using (public.is_manager());

drop trigger if exists set_updated_at on public.efiling_filings;
create trigger set_updated_at before update on public.efiling_filings
  for each row execute function public.set_updated_at();

-- =============================================================================
-- efiling_documents — the Filing Pack. Points at existing attachments rows
-- (the Document Library stays the single source of truth for files).
-- =============================================================================
create table if not exists public.efiling_documents (
  id uuid primary key default gen_random_uuid(),
  filing_id uuid not null references public.efiling_filings (id) on delete cascade,
  attachment_id uuid not null references public.attachments (id) on delete cascade,
  doc_group text not null default 'other',      -- lib/efiling/portals.js DOC_GROUPS
  label text,
  sort_order int not null default 0,
  required boolean not null default false,
  attach_state text not null default 'pending' check (attach_state in ('pending', 'attached', 'confirmed')),
  attached_at timestamptz,
  defect_id uuid,                               -- set when this file cures a defect (FK added below)
  created_at timestamptz not null default now()
);

create index if not exists efiling_documents_filing_idx on public.efiling_documents (filing_id, sort_order);

alter table public.efiling_documents enable row level security;

drop policy if exists "efiling_documents_select_staff" on public.efiling_documents;
create policy "efiling_documents_select_staff" on public.efiling_documents for select using (public.is_active_staff());
drop policy if exists "efiling_documents_insert_staff" on public.efiling_documents;
create policy "efiling_documents_insert_staff" on public.efiling_documents for insert with check (public.is_active_staff());
drop policy if exists "efiling_documents_update_staff" on public.efiling_documents;
create policy "efiling_documents_update_staff" on public.efiling_documents for update using (public.is_active_staff());
drop policy if exists "efiling_documents_delete_staff" on public.efiling_documents;
create policy "efiling_documents_delete_staff" on public.efiling_documents for delete using (public.is_active_staff());

-- =============================================================================
-- efiling_status_events — append-only history
-- =============================================================================
create table if not exists public.efiling_status_events (
  id uuid primary key default gen_random_uuid(),
  filing_id uuid not null references public.efiling_filings (id) on delete cascade,
  status text not null,
  portal_label text,
  source text not null default 'manual' check (source in ('manual', 'extension', 'system')),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now()
);

create index if not exists efiling_status_events_filing_idx on public.efiling_status_events (filing_id, created_at desc);

alter table public.efiling_status_events enable row level security;

drop policy if exists "efiling_status_events_select_staff" on public.efiling_status_events;
create policy "efiling_status_events_select_staff" on public.efiling_status_events for select using (public.is_active_staff());
drop policy if exists "efiling_status_events_insert_staff" on public.efiling_status_events;
create policy "efiling_status_events_insert_staff" on public.efiling_status_events for insert with check (public.is_active_staff());
-- No update policy: history is append-only. Managers may prune.
drop policy if exists "efiling_status_events_delete_manager" on public.efiling_status_events;
create policy "efiling_status_events_delete_manager" on public.efiling_status_events for delete using (public.is_manager());

-- =============================================================================
-- efiling_defects
-- =============================================================================
create table if not exists public.efiling_defects (
  id uuid primary key default gen_random_uuid(),
  filing_id uuid not null references public.efiling_filings (id) on delete cascade,
  description text not null,
  portal_ref text,
  status text not null default 'open' check (status in ('open', 'cured', 'refiled')),
  cure_note text,
  source text not null default 'manual' check (source in ('manual', 'extension')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  cured_at timestamptz
);

create index if not exists efiling_defects_filing_idx on public.efiling_defects (filing_id);

alter table public.efiling_defects enable row level security;

drop policy if exists "efiling_defects_select_staff" on public.efiling_defects;
create policy "efiling_defects_select_staff" on public.efiling_defects for select using (public.is_active_staff());
drop policy if exists "efiling_defects_insert_staff" on public.efiling_defects;
create policy "efiling_defects_insert_staff" on public.efiling_defects for insert with check (public.is_active_staff());
drop policy if exists "efiling_defects_update_staff" on public.efiling_defects;
create policy "efiling_defects_update_staff" on public.efiling_defects for update using (public.is_active_staff());
drop policy if exists "efiling_defects_delete_manager" on public.efiling_defects;
create policy "efiling_defects_delete_manager" on public.efiling_defects for delete using (public.is_manager());

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'efiling_documents_defect_fk') then
    alter table public.efiling_documents
      add constraint efiling_documents_defect_fk foreign key (defect_id)
      references public.efiling_defects (id) on delete set null;
  end if;
end $$;

-- =============================================================================
-- efiling_mappings — versioned field maps per portal page
-- =============================================================================
create table if not exists public.efiling_mappings (
  id uuid primary key default gen_random_uuid(),
  portal text not null,
  page_key text not null,
  version int not null default 1,
  status text not null default 'draft' check (status in ('draft', 'active', 'retired')),
  mapping jsonb not null,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  unique (portal, page_key, version)
);

-- At most one active mapping per portal page.
create unique index if not exists efiling_mappings_one_active_idx
  on public.efiling_mappings (portal, page_key) where status = 'active';

alter table public.efiling_mappings enable row level security;

drop policy if exists "efiling_mappings_select_staff" on public.efiling_mappings;
create policy "efiling_mappings_select_staff" on public.efiling_mappings for select using (public.is_active_staff());
-- Any staff member may submit a draft taught with the recorder...
drop policy if exists "efiling_mappings_insert_staff" on public.efiling_mappings;
create policy "efiling_mappings_insert_staff" on public.efiling_mappings for insert
  with check (public.is_active_staff() and (status = 'draft' or public.is_manager()));
-- ...but only a manager can activate/retire one.
drop policy if exists "efiling_mappings_update_manager" on public.efiling_mappings;
create policy "efiling_mappings_update_manager" on public.efiling_mappings for update using (public.is_manager());
drop policy if exists "efiling_mappings_delete_manager" on public.efiling_mappings;
create policy "efiling_mappings_delete_manager" on public.efiling_mappings for delete using (public.is_manager());

-- =============================================================================
-- extension_devices — paired extensions. token_hash = sha256(token) hex.
-- Inserts happen only through /api/ext/v1/pair (service role).
-- =============================================================================
create table if not exists public.extension_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  label text,
  token_hash text not null unique,
  extension_version text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists extension_devices_user_idx on public.extension_devices (user_id);

alter table public.extension_devices enable row level security;

drop policy if exists "extension_devices_select_own_or_admin" on public.extension_devices;
create policy "extension_devices_select_own_or_admin" on public.extension_devices for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "extension_devices_update_own_or_admin" on public.extension_devices;
create policy "extension_devices_update_own_or_admin" on public.extension_devices for update
  using (user_id = auth.uid() or public.is_admin());

-- =============================================================================
-- extension_pairing_codes — service role only (RLS on, no policies).
-- =============================================================================
create table if not exists public.extension_pairing_codes (
  code_hash text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists extension_pairing_codes_user_idx on public.extension_pairing_codes (user_id);

alter table public.extension_pairing_codes enable row level security;
