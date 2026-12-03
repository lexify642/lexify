-- LEXIFYI — 0010 · Fast judgment search
--
-- Judgment search (Research Library → Judgments, and the old Case
-- Intelligence lookup) took ~14 s and hit Supabase's 8-second limit, so it
-- failed. This stores each judgment's search index once and rewrites the
-- search function to use it (same inputs, same outputs).
-- Additive only: one stored column + one index. Safe to run more than once.
--
-- HOW TO RUN: Supabase dashboard → SQL Editor → New query → paste this whole
-- file → Run. Takes well under a minute.

alter table public.lx_judgments
  add column if not exists fts tsvector
  generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(subject,'') || ' ' || coalesce(headnote,'') || ' ' || coalesce(citation,''))) stored;

create index if not exists lx_judgments_fts_col on public.lx_judgments using gin (fts);

create or replace function public.lx_search_judgments(p_q text default null::text, p_yr_from integer default null::integer, p_yr_to integer default null::integer, p_judge text default null::text, p_section text default null::text, p_outcome text default null::text, p_lim integer default 25, p_off integer default 0)
 returns table(jid text, title text, citation text, decision_date date, year integer, bench text, subject text, outcome text, times_cited integer, snippet text, total bigint)
 language sql
 stable
 set search_path to 'public', 'extensions'
as $function$
  with q as (
    select case when p_q is null or p_q = '' then null else websearch_to_tsquery('simple', p_q) end as tq
  ),
  base as (
    select j.jid, j.title, j.citation, j.decision_date, j.year, j.bench, j.subject, j.outcome, j.times_cited,
           case when q.tq is null then 0 else ts_rank(j.fts, q.tq) end as rank
    from lx_judgments j, q
    where (q.tq is null or j.fts @@ q.tq)
      and (p_yr_from is null or j.year >= p_yr_from)
      and (p_yr_to is null or j.year <= p_yr_to)
      and (p_judge is null or exists (select 1 from lx_judgment_judges x where x.jid = j.jid and x.judge_id = p_judge))
      and (p_section is null or exists (select 1 from lx_judgment_sections x where x.jid = j.jid and x.section_id = p_section))
      and (p_outcome is null or j.outcome = p_outcome)
  ),
  page as (
    select b.*, count(*) over () as total
    from base b
    order by b.rank desc, b.times_cited desc, b.year desc
    limit p_lim offset p_off
  )
  select p.jid, p.title, p.citation, p.decision_date, p.year, p.bench, p.subject, p.outcome, p.times_cited,
         case when q.tq is null then left(coalesce(j.headnote,''), 260)
              else ts_headline('simple', coalesce(j.headnote, j.subject, ''), q.tq, 'MaxFragments=1,MaxWords=40,MinWords=15,StartSel=<mark>,StopSel=</mark>') end,
         p.total
  from page p
  join lx_judgments j on j.jid = p.jid
  cross join q
  order by p.rank desc, p.times_cited desc, p.year desc
$function$;
