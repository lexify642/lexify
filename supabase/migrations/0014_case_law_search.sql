-- LEXIFYI — 0014 · Fast Supreme Court search for the Case Law and Ask pages
--
-- Judgment search took 10 to 14 seconds because the search words were hidden
-- from the query planner, so it never used the index that 0008 already
-- created. This function plans each search with the real words, so the index
-- is used and a search takes about one to three seconds, usually less.
--
-- It adds ONE function. No column, no index, no data: it uses no storage.
-- (0010 fixes the same problem by storing a second copy of the search data.
-- Do not run 0010 on the free Supabase plan: the database is close to the
-- plan's 500 MB limit. 0014 makes it unnecessary.)
--
-- HOW TO RUN: Supabase dashboard → SQL Editor → New query → paste this whole
-- file → Run. Safe to run more than once.

create or replace function public.lx_find_judgments(
  p_q       text    default null,   -- web-style: words, "exact phrase", or, -not
  p_yr_from integer default null,
  p_yr_to   integer default null,
  p_judge   text    default null,   -- judge_id
  p_section text    default null,   -- section_id
  p_act     text    default null,   -- act_id: any section of the Act
  p_outcome text    default null,
  p_subject text    default null,
  p_sort    text    default 'relevance', -- relevance | latest | cited
  p_lim     integer default 20,
  p_off     integer default 0
)
returns table (
  jid text, title text, citation text, neutral_citation text, decision_date date, year integer,
  bench text, subject text, outcome text, times_cited integer, pdf text, snippet text, total bigint
)
language plpgsql
stable
security invoker
set search_path to 'public', 'extensions'
as $function$
declare
  v_tq tsquery := null;
begin
  if coalesce(trim(p_q), '') <> '' then
    v_tq := websearch_to_tsquery('simple', p_q);
    if numnode(v_tq) = 0 then v_tq := null; end if;
  end if;

  -- EXECUTE … USING plans the statement with the actual values, which is what
  -- lets Postgres use lx_judgments_fts. The values are never pasted into SQL.
  return query execute $sql$
    with hits as materialized (
      select j.jid, j.year, j.decision_date, coalesce(j.times_cited, 0) as cited,
             case when $1 is null then false else to_tsvector('simple', coalesce(j.title, '')) @@ $1 end as in_title
      from lx_judgments j
      where ($1 is null or to_tsvector('simple', coalesce(j.title,'') || ' ' || coalesce(j.subject,'') || ' ' || coalesce(j.headnote,'') || ' ' || coalesce(j.citation,'')) @@ $1)
        and ($2 is null or j.year >= $2)
        and ($3 is null or j.year <= $3)
        and ($4 is null or j.jid in (select x.jid from lx_judgment_judges x where x.judge_id = $4))
        and ($5 is null or j.jid in (select x.jid from lx_judgment_sections x where x.section_id = $5))
        and ($6 is null or j.jid in (select x.jid from lx_judgment_sections x join lx_sections s on s.section_id = x.section_id where s.act_id = $6))
        and ($7 is null or j.outcome = $7)
        and ($8 is null or j.subject = $8)
    ),
    ordered as (
      select h.*, row_number() over (
        order by
          case when $9 = 'latest' then h.decision_date end desc nulls last,
          case when $9 = 'relevance' and $1 is not null then h.in_title end desc nulls last,
          h.cited desc, h.year desc, h.jid
      ) as rn
      from hits h
    ),
    -- Ranking reads each headnote, so only the 100 strongest matches are ranked.
    ranked as (
      select o.jid, o.rn,
             case when $9 = 'relevance' and $1 is not null and o.rn <= 100 then (
               select ts_rank(to_tsvector('simple', coalesce(j.title,'') || ' ' || coalesce(j.subject,'') || ' ' || coalesce(j.headnote,'')), $1, 1)
                      * (1 + ln(1 + o.cited) / 6.0) + (case when o.in_title then 1 else 0 end)
               from lx_judgments j where j.jid = o.jid
             ) end as score
      from ordered o
    ),
    page as (
      select r.jid, row_number() over (order by r.score desc nulls last, r.rn) as pos
      from ranked r
      order by r.score desc nulls last, r.rn
      limit $10 offset $11
    )
    select j.jid, j.title, j.citation, j.neutral_citation, j.decision_date, j.year, j.bench, j.subject, j.outcome,
           coalesce(j.times_cited, 0), j.pdf,
           case when $1 is null then left(coalesce(j.headnote, ''), 280)
                else ts_headline('simple', left(coalesce(j.headnote, j.subject, ''), 20000), $1, 'MaxFragments=1,MaxWords=45,MinWords=18,StartSel=<mark>,StopSel=</mark>') end,
           (select count(*) from hits)
    from page p join lx_judgments j on j.jid = p.jid
    order by p.pos
  $sql$
  using v_tq, p_yr_from, p_yr_to, nullif(p_judge, ''), nullif(p_section, ''), nullif(p_act, ''), nullif(p_outcome, ''), nullif(p_subject, ''),
        coalesce(p_sort, 'relevance'), least(greatest(coalesce(p_lim, 20), 1), 50), greatest(coalesce(p_off, 0), 0);
end
$function$;

revoke all on function public.lx_find_judgments(text, integer, integer, text, text, text, text, text, text, integer, integer) from public, anon;
grant execute on function public.lx_find_judgments(text, integer, integer, text, text, text, text, text, text, integer, integer) to authenticated, service_role;
