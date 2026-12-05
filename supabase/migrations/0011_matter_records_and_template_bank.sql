-- 0011: per-matter "briefcase" records (client interview, case health check, saved title search,
-- court-fee calculations, intelligence reports, research notes) and a fast summary of the
-- Template Bank (lx_templates) by language and document type for the merged Template Bank page.

create table if not exists public.matter_records (
  id uuid primary key default gen_random_uuid(),
  matter_id uuid not null references public.matters (id) on delete cascade,
  kind text not null check (kind in ('interview','health_check','intelligence','title_search','court_fee','research','note')),
  title text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists matter_records_matter_idx on public.matter_records (matter_id, kind, updated_at desc);
alter table public.matter_records enable row level security;
drop policy if exists matter_records_select_staff on public.matter_records;
create policy matter_records_select_staff on public.matter_records for select using (public.is_active_staff());
drop policy if exists matter_records_insert_staff on public.matter_records;
create policy matter_records_insert_staff on public.matter_records for insert with check (public.is_active_staff());
drop policy if exists matter_records_update_staff on public.matter_records;
create policy matter_records_update_staff on public.matter_records for update using (public.is_active_staff());
drop policy if exists matter_records_delete_staff on public.matter_records;
create policy matter_records_delete_staff on public.matter_records for delete using (public.is_active_staff());
drop trigger if exists set_updated_at on public.matter_records;
create trigger set_updated_at before update on public.matter_records for each row execute function public.set_updated_at();

-- Template Bank summary: one row per language + document type.
create or replace view public.lx_template_types with (security_invoker = true) as
  select coalesce(language, 'English') as language,
         coalesce(nullif(builder_document, ''), nullif(document_type, ''), 'Other') as doc_type,
         min(law_area) as law_area,
         count(*)::int as n
  from public.lx_templates
  where duplicate_of is null
  group by 1, 2;
grant select on public.lx_template_types to authenticated;

-- Clause alternatives for the Drafting Engine's Word editor (English uses the full-text index).
create or replace function public.lx_clause_alternates(p_q text, p_lang text default 'English', p_type text default null, p_lim int default 25)
returns table (clause_id text, category text, type text, name text, text text, risk_level text, statutory_basis text, document_type text, rank real)
language sql stable security invoker set search_path = public, extensions as $$
  with q as (select websearch_to_tsquery('simple', coalesce(p_q, '')) as tsq)
  select c.clause_id, c.category, c.type, c.name, c.text, c.risk_level, c.statutory_basis, c.document_type,
         ts_rank(to_tsvector('simple', coalesce(c.name,'') || ' ' || coalesce(c.text,'')), q.tsq) as rank
  from lx_clauses c, q
  where c.language = 'English' and p_lang = 'English'
    and to_tsvector('simple', coalesce(c.name,'') || ' ' || coalesce(c.text,'')) @@ q.tsq
    and (p_type is null or p_type = '' or c.type ilike '%' || p_type || '%')
  union all
  select c.clause_id, c.category, c.type, c.name, c.text, c.risk_level, c.statutory_basis, c.document_type, 0
  from lx_clauses c
  where p_lang <> 'English' and c.language = p_lang
    and ((p_type is not null and p_type <> '' and c.type ilike '%' || p_type || '%')
         or (coalesce(p_q,'') <> '' and c.name ilike '%' || split_part(p_q, ' ', 1) || '%'))
  order by rank desc
  limit least(greatest(p_lim, 1), 50);
$$;
grant execute on function public.lx_clause_alternates(text, text, text, int) to authenticated;

-- Admin panel: table/column/primary-key metadata (service role only).
create or replace function public.admin_table_info()
returns table (table_name text, approx_rows bigint, columns jsonb, pk text[])
language sql stable security definer set search_path = public, pg_catalog as $$
  select c.relname::text,
         greatest(c.reltuples, 0)::bigint,
         (select jsonb_agg(jsonb_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'nullable', not a.attnotnull,
                  'default', pg_get_expr(d.adbin, d.adrelid)) order by a.attnum)
            from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
            where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),
         coalesce((select array_agg(a.attname::text order by array_position(i.indkey::int2[], a.attnum))
            from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
            where i.indrelid = c.oid and i.indisprimary), '{}')
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
  order by c.relname;
$$;
revoke all on function public.admin_table_info() from public, anon, authenticated;
grant execute on function public.admin_table_info() to service_role;

-- Word uploads to the Template Bank keep the original .docx (legal-drafts/template-bank/<id>.docx).
alter table lx_templates add column if not exists file_path text;
alter table lx_templates add column if not exists source text;
alter table lx_templates add column if not exists created_at timestamptz default now();
