-- 0008 · Lexifyi legal knowledge base
-- Read-only reference data loaded from Desktop\LEXIFYI DATABASE by
-- scripts/load-knowledge-base.mjs. Every table is prefixed lx_ so it never
-- collides with the firm's own working tables (matters, tasks, drafts...).
-- All rows are readable by any active staff member; only the service role
-- (the loader) writes. Everything links through the permanent IDs from the
-- ID REGISTRY, so one record can be reached from every other.

create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────── Bare acts ─────────────────────────
create table if not exists lx_acts (
  act_id        text primary key,            -- CEN-1872-9, MH-1966-41, COI-1950
  title         text not null,
  year          int,
  act_no        text,
  date_of_assent text,
  ministry      text,                        -- or department for State Acts
  jurisdiction  text not null default 'central',  -- central | maharashtra | constitution
  status        text not null default 'in_force', -- in_force | repealed
  status_note   text,                        -- e.g. "Repealed by BNS w.e.f. 01-07-2024"
  short_code    text,           -- common abbreviation (BNS, CrPC, NI Act…)
  replaced_by   text,                        -- act_id of the new Act, when known
  section_count int default 0,
  source_pdf    text,
  marathi_pdf   text
);
create index if not exists lx_acts_title_trgm on lx_acts using gin (title extensions.gin_trgm_ops);
create index if not exists lx_acts_year on lx_acts (year);

create table if not exists lx_sections (
  section_id    text primary key,            -- CEN-2023-45:S82
  act_id        text not null references lx_acts(act_id) on delete cascade,
  seq           int,
  kind          text,                        -- SECTION | RULE | SCHEDULE | ARTICLE | ORDER
  number        text,
  title         text,
  chapter       text,
  text          text,                        -- current text
  text_as_passed text,                       -- only stored when it differs
  footnotes     text
);
create index if not exists lx_sections_act on lx_sections (act_id, seq);
create index if not exists lx_sections_number on lx_sections (act_id, number);
create index if not exists lx_sections_fts on lx_sections using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(text,'')));

create table if not exists lx_section_events (    -- amendment history
  event_id      text primary key,
  section_id    text,
  act_id        text,
  provision     text,
  change        text,
  amending_act  text,
  wef           text,
  footnote      text
);
create index if not exists lx_section_events_section on lx_section_events (section_id);
create index if not exists lx_section_events_act on lx_section_events (act_id);

create table if not exists lx_correspondence (    -- old law ↔ new law
  id            bigserial primary key,
  old_act       text, old_section text, old_section_id text,
  new_act       text, new_section text, new_section_id text,
  subject       text, note text
);
create index if not exists lx_corr_old on lx_correspondence (old_section_id);
create index if not exists lx_corr_new on lx_correspondence (new_section_id);

-- ───────────────────────── Judgments ─────────────────────────
create table if not exists lx_judges (
  judge_id      text primary key,
  name          text not null,
  judgments     int, authored int, first_year int, last_year int
);
create index if not exists lx_judges_name_trgm on lx_judges using gin (name extensions.gin_trgm_ops);

create table if not exists lx_judgments (
  jid               text primary key,         -- 2024INSC123 / XJ-0001
  court             text not null default 'Supreme Court of India',
  citation          text,
  neutral_citation  text,
  title             text,
  decision_date     date,
  year              int,
  bench             text,
  bench_strength    int,
  author            text,
  case_type         text,
  app_type          text,
  subject           text,
  outcome           text,
  disposal          text,
  result            text,
  is_bail           boolean default false,
  bail_result       text,
  acts              text,
  sections          text,
  new_law           text,
  articles          text,
  times_cited       int default 0,
  headnote          text,
  catchwords        text,
  pdf               text
);
create index if not exists lx_judgments_year on lx_judgments (year desc);
create index if not exists lx_judgments_title_trgm on lx_judgments using gin (title extensions.gin_trgm_ops);
create index if not exists lx_judgments_fts on lx_judgments using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(subject,'') || ' ' || coalesce(headnote,'') || ' ' || coalesce(citation,'')));

create table if not exists lx_judgment_judges (
  jid text, judge_id text, is_author boolean default false,
  primary key (jid, judge_id)
);
create index if not exists lx_jj_judge on lx_judgment_judges (judge_id);

create table if not exists lx_judgment_sections (
  jid text, section_id text,
  primary key (jid, section_id)
);
create index if not exists lx_js_section on lx_judgment_sections (section_id);

create table if not exists lx_judgment_citations (
  jid text, cited_jid text,
  primary key (jid, cited_jid)
);
create index if not exists lx_jc_cited on lx_judgment_citations (cited_jid);

create table if not exists lx_judge_stats (
  judge_id text, dimension text, category text,
  decided int, authored int, appellant_succeeded int, partly int, failed int,
  success_rate_pct numeric, bail_granted int, bail_refused int
);
create index if not exists lx_judge_stats_judge on lx_judge_stats (judge_id);

-- ───────────────────────── Dictionary ─────────────────────────
create table if not exists lx_terms (
  term_id       text primary key,            -- TERM:00001 / MAX:0001 / CON:...
  kind          text not null default 'word',-- word | maxim | concept
  term          text not null,
  meaning       text,
  meaning_source text,
  hindi         text, marathi text, gujarati text,
  explanation   text,
  illustration  text,
  statutory_definition text,
  defined_in    text,
  leading_judgments text,
  status        text
);
create index if not exists lx_terms_term_trgm on lx_terms using gin (term extensions.gin_trgm_ops);
create index if not exists lx_terms_kind on lx_terms (kind, term);

create table if not exists lx_term_sections (
  term_id text, section_id text, primary key (term_id, section_id)
);
create index if not exists lx_ts_section on lx_term_sections (section_id);

create table if not exists lx_term_judgments (
  term_id text, jid text, para text, primary key (term_id, jid)
);
create index if not exists lx_tj_jid on lx_term_judgments (jid);

-- ───────────────────────── Element library ─────────────────────────
create table if not exists lx_offences (
  element_id    text primary key,            -- EL:BNS:82
  act           text,
  act_id        text,
  section       text,
  section_id    text,
  offence       text,
  chapter       text,
  punishment    text,
  cognizable    text, bailable text, triable_by text,
  compoundable  text, compoundable_by text,
  old_equivalent text,
  practice_points text,
  related       text
);
create index if not exists lx_offences_section on lx_offences (section_id);
create index if not exists lx_offences_act on lx_offences (act);

create table if not exists lx_ingredients (
  element_id text, no int, ingredient text, evidence text, cite text, status text
);
create index if not exists lx_ingredients_el on lx_ingredients (element_id, no);
create table if not exists lx_defences (
  element_id text, defence text, basis text, status text
);
create index if not exists lx_defences_el on lx_defences (element_id);
create table if not exists lx_presumptions (
  element_id text, presumption text, basis text, status text
);
create index if not exists lx_presumptions_el on lx_presumptions (element_id);

-- ───────────────────────── Templates & clauses ─────────────────────────
create table if not exists lx_templates (
  template_id   text primary key,            -- T-EN-00001
  name          text not null,
  language      text,
  document_type text,
  builder_document text,
  law_area      text,
  category      text,
  engine_id     text,
  clause_count  int,
  hindi_ids     text, marathi_ids text, gujarati_ids text,
  duplicate_of  text,
  review_status text
);
alter table lx_templates add column if not exists clause_ids text[];  -- clauses in file order
create index if not exists lx_templates_clauses on lx_templates using gin (clause_ids);
create index if not exists lx_templates_name_trgm on lx_templates using gin (name extensions.gin_trgm_ops);
create index if not exists lx_templates_lang on lx_templates (language, document_type);

create table if not exists lx_clauses (
  clause_id     text primary key,
  also_ids      text,            -- other clause-bank ids that carry the identical text
  language      text,
  category      text,
  type          text,
  name          text,
  text          text,
  document_type text,
  law_area      text,
  risk_level    text,
  status        text,
  law_update_note text,
  english_clause_id text,
  court_or_forum text,
  statutory_basis text
);
create index if not exists lx_clauses_lang on lx_clauses (language, category);
create index if not exists lx_clauses_fts on lx_clauses using gin (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(text,''))) where language = 'English';
create index if not exists lx_clauses_name_trgm on lx_clauses using gin (name extensions.gin_trgm_ops) where language <> 'English';


create table if not exists lx_clause_sections (
  clause_id text, section_id text, reference text,
  primary key (clause_id, section_id)
);
create index if not exists lx_cs_section on lx_clause_sections (section_id);

-- ───────────────────────── Fees & limitation ─────────────────────────
create table if not exists lx_fee_bands (
  band_id text primary key, jurisdiction text, fee_table text, band_no int,
  value_from numeric, value_to numeric, fee_inr numeric, beyond_rule text,
  legal_basis text, status text, source_url text
);
create index if not exists lx_fee_bands_j on lx_fee_bands (jurisdiction, fee_table, band_no);

create table if not exists lx_limitation (
  lim_id text primary key, scope text, state_ut text, category text, proceeding text, provision text,
  period_value numeric, period_unit text, period_text text, time_begins_from text, condonation text,
  status text, source text
);
create index if not exists lx_limitation_cat on lx_limitation (category);

-- ───────────────────────── Registry & stats ─────────────────────────
-- Compress medium-sized rows as well (Postgres only compresses rows over ~2 KB by default).
-- Keeps the knowledge base inside the free plan's 500 MB.
alter table lx_clauses   set (toast_tuple_target = 256);
alter table lx_sections  set (toast_tuple_target = 256);
alter table lx_judgments set (toast_tuple_target = 256);
alter table lx_terms     set (toast_tuple_target = 256);

create table if not exists lx_meta (
  key text primary key, value jsonb, updated_at timestamptz default now()
);

-- ───────────────────────── Row level security ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['lx_acts','lx_sections','lx_section_events','lx_correspondence','lx_judges','lx_judgments',
    'lx_judgment_judges','lx_judgment_sections','lx_judgment_citations','lx_judge_stats','lx_terms','lx_term_sections',
    'lx_term_judgments','lx_offences','lx_ingredients','lx_defences','lx_presumptions','lx_templates','lx_clauses',
    'lx_clause_sections','lx_fee_bands','lx_limitation','lx_meta']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format('create policy %I on %I for select to authenticated using (public.is_active_staff())', t || '_read', t);
  end loop;
end $$;

-- ───────────────────────── Search functions ─────────────────────────
-- One box searches everything (command palette).
create or replace function lx_search_all(p_q text, p_lim int default 6)
returns table (kind text, id text, title text, subtitle text, rank real)
language sql stable security invoker set search_path = public, extensions as $$
  with qq as (select websearch_to_tsquery('simple', p_q) as tsq, p_q as raw,
                     upper(substring(p_q from '(\d+[A-Za-z]{0,2})')) as num,
                     nullif(trim(regexp_replace(regexp_replace(p_q, '\d+[A-Za-z]{0,2}', ' ', 'g'),
                            '(?i)\m(u/s|under|sections?|sec|s|articles?|art|of|the)\M\.?', ' ', 'g')), '') as rest)
  -- direct hit: "BNSS 482", "s. 138 NI Act", "Article 21", "section 302 IPC"
  (select 'section', s.section_id, coalesce(a.title,'') || ' — ' || case when s.kind='ARTICLE' then 'Art. ' else 's. ' end || s.number, coalesce(s.title,''),
          (case when a.act_id = 'LX-ACT-COI' and p_q ~* '\marticle|\mart\.' then 10 when qq.rest is null then 3 when upper(a.short_code) = upper(qq.rest) then 10 else 6 end)::real
     from qq join lx_sections s on upper(s.number) = qq.num join lx_acts a using (act_id)
    where qq.num is not null
      and (qq.rest is null and a.short_code is not null
           or upper(a.short_code) = upper(qq.rest)
           or (length(qq.rest) > 3 and a.title ilike '%' || qq.rest || '%')
           or (qq.rest ~* '^(constitution|coi)$' and a.act_id = 'LX-ACT-COI')
           or (p_q ~* '\marticle|\mart\.' and a.act_id = 'LX-ACT-COI'))
    order by 5 desc, a.status, a.year desc limit p_lim)
  union all
  (select 'act', a.act_id, a.title, coalesce(a.year::text,'') || case when a.status='repealed' then ' · repealed' else '' end,
          similarity(a.title, qq.raw)
     from lx_acts a, qq where a.title % qq.raw or a.title ilike '%' || qq.raw || '%'
     order by similarity(a.title, qq.raw) desc limit p_lim)
  union all
  (select 'section', s.section_id, coalesce(a.title,'') || ' — s. ' || coalesce(s.number,''), coalesce(s.title,''),
          ts_rank(to_tsvector('simple', coalesce(s.title,'') || ' ' || coalesce(s.text,'')), qq.tsq)
     from lx_sections s join lx_acts a using (act_id), qq
     where to_tsvector('simple', coalesce(s.title,'') || ' ' || coalesce(s.text,'')) @@ qq.tsq
     order by 5 desc limit p_lim)
  union all
  (select 'judgment', j.jid, j.title, coalesce(j.citation,'') || ' · ' || coalesce(j.year::text,''),
          ts_rank(to_tsvector('simple', coalesce(j.title,'') || ' ' || coalesce(j.subject,'') || ' ' || coalesce(j.headnote,'') || ' ' || coalesce(j.citation,'')), qq.tsq)
     from lx_judgments j, qq
     where to_tsvector('simple', coalesce(j.title,'') || ' ' || coalesce(j.subject,'') || ' ' || coalesce(j.headnote,'') || ' ' || coalesce(j.citation,'')) @@ qq.tsq
     order by 5 desc, j.times_cited desc limit p_lim)
  union all
  (select case when t.kind='word' then 'term' else t.kind end, t.term_id, t.term, left(coalesce(t.meaning, t.explanation, ''), 120), similarity(t.term, qq.raw)
     from lx_terms t, qq where t.term % qq.raw or t.term ilike qq.raw || '%'
     order by similarity(t.term, qq.raw) desc limit p_lim)
  union all
  (select 'template', tp.template_id, tp.name, coalesce(tp.language,'') || ' · ' || coalesce(tp.document_type,''), similarity(tp.name, qq.raw)
     from lx_templates tp, qq where tp.duplicate_of is null and (tp.name % qq.raw or tp.name ilike '%' || qq.raw || '%')
     order by similarity(tp.name, qq.raw) desc limit p_lim)
  union all
  (select 'offence', o.element_id, coalesce(o.offence,''), coalesce(o.act,'') || ' s. ' || coalesce(o.section,''), similarity(coalesce(o.offence,''), qq.raw)
     from lx_offences o, qq where o.offence ilike '%' || qq.raw || '%'
     order by 5 desc limit p_lim)
$$;

create or replace function lx_search_sections(p_q text, p_act text default null, p_lim int default 30, p_off int default 0)
returns table (section_id text, act_id text, act_title text, number text, title text, snippet text, rank real)
language sql stable security invoker set search_path = public, extensions as $$
  select s.section_id, s.act_id, a.title, s.number, s.title,
         ts_headline('simple', coalesce(s.text,''), websearch_to_tsquery('simple', p_q), 'MaxFragments=2,MaxWords=30,MinWords=12,StartSel=<mark>,StopSel=</mark>'),
         ts_rank(to_tsvector('simple', coalesce(s.title,'') || ' ' || coalesce(s.text,'')), websearch_to_tsquery('simple', p_q))
  from lx_sections s join lx_acts a using (act_id)
  where to_tsvector('simple', coalesce(s.title,'') || ' ' || coalesce(s.text,'')) @@ websearch_to_tsquery('simple', p_q)
    and (p_act is null or s.act_id = p_act)
  order by 7 desc limit p_lim offset p_off
$$;

create or replace function lx_search_judgments(p_q text default null, p_yr_from int default null, p_yr_to int default null,
  p_judge text default null, p_section text default null, p_outcome text default null, p_lim int default 25, p_off int default 0)
returns table (jid text, title text, citation text, decision_date date, year int, bench text, subject text, outcome text,
  times_cited int, snippet text, total bigint)
language sql stable security invoker set search_path = public, extensions as $$
  with base as (
    select j.* from lx_judgments j
    where (p_q is null or p_q = '' or to_tsvector('simple', coalesce(j.title,'') || ' ' || coalesce(j.subject,'') || ' ' || coalesce(j.headnote,'') || ' ' || coalesce(j.citation,'')) @@ websearch_to_tsquery('simple', p_q))
      and (p_yr_from is null or j.year >= p_yr_from)
      and (p_yr_to is null or j.year <= p_yr_to)
      and (p_judge is null or exists (select 1 from lx_judgment_judges x where x.jid = j.jid and x.judge_id = p_judge))
      and (p_section is null or exists (select 1 from lx_judgment_sections x where x.jid = j.jid and x.section_id = p_section))
      and (p_outcome is null or j.outcome = p_outcome)
  )
  select b.jid, b.title, b.citation, b.decision_date, b.year, b.bench, b.subject, b.outcome, b.times_cited,
         case when p_q is null or p_q = '' then left(coalesce(b.headnote,''), 260)
              else ts_headline('simple', coalesce(b.headnote, b.subject, ''), websearch_to_tsquery('simple', p_q), 'MaxFragments=1,MaxWords=40,MinWords=15,StartSel=<mark>,StopSel=</mark>') end,
         count(*) over ()
  from base b
  order by case when p_q is null or p_q = '' then 0 else ts_rank(to_tsvector('simple', coalesce(b.title,'') || ' ' || coalesce(b.subject,'') || ' ' || coalesce(b.headnote,'') || ' ' || coalesce(b.citation,'')), websearch_to_tsquery('simple', p_q)) end desc,
           b.times_cited desc, b.year desc
  limit p_lim offset p_off
$$;

create or replace function lx_search_clauses(p_q text default null, p_lang text default null, p_cat text default null, p_lim int default 30, p_off int default 0)
returns table (clause_id text, language text, category text, type text, name text, text text, risk_level text, status text, total bigint)
language sql stable security invoker set search_path = public, extensions as $$
  -- English clauses use the full-text index; Hindi / Marathi / Gujarati clauses use name + text matching.
  with hits as (
    select c.* from lx_clauses c
     where c.language = 'English' and coalesce(p_lang, 'English') = 'English'
       and (coalesce(p_q, '') = '' or to_tsvector('simple', coalesce(c.name,'') || ' ' || coalesce(c.text,'')) @@ websearch_to_tsquery('simple', p_q))
    union all
    select c.* from lx_clauses c
     where c.language <> 'English' and (p_lang is null or c.language = p_lang) and p_lang is distinct from 'English'
       and (coalesce(p_q, '') = '' or c.name ilike '%' || p_q || '%' or c.text ilike '%' || p_q || '%' or c.clause_id = p_q)
  )
  select h.clause_id, h.language, h.category, h.type, h.name, h.text, h.risk_level, h.status, count(*) over ()
    from hits h
   where (p_cat is null or h.category = p_cat)
   order by h.language, h.clause_id
   limit p_lim offset p_off
$$;

grant execute on function lx_search_all(text,int), lx_search_sections(text,text,int,int),
  lx_search_judgments(text,int,int,text,text,text,int,int), lx_search_clauses(text,text,text,int,int) to authenticated;
