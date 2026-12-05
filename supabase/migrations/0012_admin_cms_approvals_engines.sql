-- 0012: admin panel content editing, sign-in approvals, drafting-engine edits, template versions.

-- Every Excel column is kept: columns without a database field go into `extra`.
do $$ declare t text; begin
  foreach t in array array['lx_acts','lx_sections','lx_offences','lx_ingredients','lx_defences','lx_presumptions','lx_terms','lx_clauses','lx_fee_bands','lx_limitation','lx_templates','lx_judges']
  loop execute format('alter table %I add column if not exists extra jsonb not null default ''{}''::jsonb', t); end loop;
end $$;

-- Row ids so these child lists can be edited one row at a time.
do $$ declare t text; begin
  foreach t in array array['lx_ingredients','lx_defences','lx_presumptions','lx_judge_stats']
  loop
    if not exists (select 1 from information_schema.columns where table_schema='public' and table_name=t and column_name='rid') then
      execute format('alter table %I add column rid bigint generated always as identity', t);
      execute format('alter table %I add primary key (rid)', t);
    end if;
  end loop;
end $$;

-- Admin edits to drafting engines (merged over public/engines/engines.json).
create table if not exists public.lx_engines (
  engine_id text primary key, data jsonb, deleted boolean not null default false,
  updated_by_name text, updated_at timestamptz not null default now()
);
alter table public.lx_engines enable row level security;
drop policy if exists lx_engines_read on public.lx_engines;
create policy lx_engines_read on public.lx_engines for select to authenticated using (public.is_active_staff());

-- Template Bank Word files: every save is a version (who, when, what changed).
create table if not exists public.lx_template_versions (
  id uuid primary key default gen_random_uuid(), template_id text not null, version int not null, file_path text,
  summary text, changes jsonb not null default '{}'::jsonb, edited_by uuid references public.profiles(id) on delete set null,
  edited_by_name text, created_at timestamptz not null default now()
);
create index if not exists lx_template_versions_t on public.lx_template_versions (template_id, version desc);
alter table public.lx_template_versions enable row level security;
drop policy if exists lx_template_versions_read on public.lx_template_versions;
create policy lx_template_versions_read on public.lx_template_versions for select to authenticated using (public.is_active_staff());

-- Sign-in approvals.
alter table public.profiles add column if not exists approval_status text not null default 'approved';
alter table public.profiles add column if not exists requested_at timestamptz;
alter table public.profiles drop constraint if exists profiles_approval_status_check;
alter table public.profiles add constraint profiles_approval_status_check check (approval_status in ('pending','approved','rejected'));

-- admin_table_info(): identity columns are reported as default 'identity'.
create or replace function public.admin_table_info()
returns table (table_name text, approx_rows bigint, columns jsonb, pk text[])
language sql stable security definer set search_path = public, pg_catalog as $$
  select c.relname::text, greatest(c.reltuples, 0)::bigint,
         (select jsonb_agg(jsonb_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'nullable', not a.attnotnull,
                  'default', coalesce(pg_get_expr(d.adbin, d.adrelid), case when a.attidentity <> '' then 'identity' end)) order by a.attnum)
            from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
            where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),
         coalesce((select array_agg(a.attname::text order by array_position(i.indkey::int2[], a.attnum))
            from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
            where i.indrelid = c.oid and i.indisprimary), '{}')
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' order by c.relname;
$$;
revoke all on function public.admin_table_info() from public, anon, authenticated;
grant execute on function public.admin_table_info() to service_role;
