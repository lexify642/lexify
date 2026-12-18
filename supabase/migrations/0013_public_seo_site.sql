-- 0013 · Public, search-engine-visible site: blog + bare acts
-- Until now every page needed a staff login, so Google and AI search tools
-- (ChatGPT, Perplexity, Gemini, Claude) could not read anything. This opens
-- ONLY public-law text and published blog posts to anonymous visitors.
-- Everything else (judgments analysis, element library, clause bank,
-- templates, matters, clients…) stays staff-only.
-- Run once in Supabase → SQL Editor.

-- ───────────────────────── Blog posts ─────────────────────────
create table if not exists public.lx_blog_posts (
  slug               text primary key,                 -- url: /blog/<slug>
  title              text not null,
  category           text not null default 'drafting', -- drafting | bare-acts | law-questions | news
  description        text,                             -- meta description, ~150 characters
  keywords           text,                             -- comma separated, the searches this post targets
  body               text,                             -- Markdown
  faqs               text,                             -- "Q: …" / "A: …" pairs, shown on the page and as FAQ schema
  related_act_id     text,                             -- lx_acts.act_id, links the post to its bare act
  related_section_id text,                             -- lx_sections.section_id, shows the post on that section page
  cover_image        text,
  author             text default 'LEXIFYI Legal Team',
  status             text not null default 'draft',    -- draft | published
  published_at       timestamptz,
  updated_at         timestamptz not null default now(),
  extra              jsonb not null default '{}'::jsonb
);
create index if not exists lx_blog_posts_status on public.lx_blog_posts (status, published_at desc);
create index if not exists lx_blog_posts_section on public.lx_blog_posts (related_section_id);
create index if not exists lx_blog_posts_act on public.lx_blog_posts (related_act_id);

create or replace function public.lx_blog_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
drop trigger if exists lx_blog_touch on public.lx_blog_posts;
create trigger lx_blog_touch before insert or update on public.lx_blog_posts for each row execute function public.lx_blog_touch();

alter table public.lx_blog_posts enable row level security;
drop policy if exists lx_blog_posts_public_read on public.lx_blog_posts;
create policy lx_blog_posts_public_read on public.lx_blog_posts for select to anon, authenticated using (status = 'published');
drop policy if exists lx_blog_posts_staff_read on public.lx_blog_posts;
create policy lx_blog_posts_staff_read on public.lx_blog_posts for select to authenticated using (public.is_active_staff());
-- writes go through the admin panel (service role), so no insert/update policy is needed.

-- ───────────────────────── Bare acts become public ─────────────────────────
-- Statute text is public law; reading it needs no login.
do $$
declare t text;
begin
  foreach t in array array['lx_acts','lx_sections','lx_section_events','lx_correspondence']
  loop
    execute format('drop policy if exists %I on %I', t || '_public_read', t);
    execute format('create policy %I on %I for select to anon using (true)', t || '_public_read', t);
  end loop;
end $$;

-- Offence classification (punishment, bailable, cognizable, triable by,
-- compoundable) for a section, plus how many SC judgments apply it.
-- Only these columns leave the database; practice points, ingredients and
-- defences stay inside the app.
create or replace function public.lx_public_section_facts(p_section_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'offences', coalesce((
      select jsonb_agg(jsonb_build_object(
        'offence', o.offence, 'punishment', o.punishment, 'cognizable', o.cognizable, 'bailable', o.bailable,
        'triable_by', o.triable_by, 'compoundable', o.compoundable, 'old_equivalent', o.old_equivalent))
      from lx_offences o where o.section_id = p_section_id), '[]'::jsonb),
    'judgments', (select count(*) from lx_judgment_sections js where js.section_id = p_section_id)
  );
$$;
revoke all on function public.lx_public_section_facts(text) from public;
grant execute on function public.lx_public_section_facts(text) to anon, authenticated;
