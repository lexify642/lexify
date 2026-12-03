import Link from "next/link";
import { db, pageOf, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty, withParams, StatusBadge } from "@/components/library/ui";
import { hrefFor, shortCategory } from "@/lib/library/links";

export const metadata = { title: "Template Bank · LEXIFYI" };
const LANGS = ["English", "Hindi", "Marathi", "Gujarati"];
const DOCS = ["Plaint", "Written Statement", "Bail", "Notice", "Affidavit", "Agreement", "Sale Deed", "Power of Attorney", "Petition", "Application", "Appeal", "Will"];

export default async function TemplatesPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from, to } = pageOf(sp, 30);
  const q = likeSafe(sp.q);
  const lang = sp.lang || "English";
  const sb = await db();
  let query = sb.from("lx_templates").select("template_id,name,language,document_type,builder_document,law_area,category,clause_count,review_status", { count: "exact" })
    .is("duplicate_of", null);
  if (lang !== "all") query = query.eq("language", lang);
  if (q) query = query.or(`name.ilike.%${q}%,document_type.ilike.%${q}%,builder_document.ilike.%${q}%,category.ilike.%${q}%`);
  if (sp.area) query = query.ilike("law_area", `%${likeSafe(sp.area)}%`);
  const { data, count } = await query.order("name").range(from, to);
  const params = { q: sp.q, lang: sp.lang, area: sp.area };

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Template Bank" }]} />
      <Head eyebrow="Drafting" title="Template Bank" sub="Court pleadings, applications, notices, deeds and agreements in four languages. Each template is assembled from numbered clauses you can reuse anywhere." />
      <div className="lx-tabs">
        {[...LANGS, "all"].map((l) => <Link key={l} className={`lx-tab${lang === l ? " on" : ""}`} href={withParams("/library/templates", { q: sp.q, area: sp.area }, { lang: l })}>{l === "all" ? "All languages" : l}</Link>)}
      </div>
      <form className="lx-search" action="/library/templates">
        <input type="hidden" name="lang" value={lang} />
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder="Template name or type — bail application, sale deed, legal notice…" />
        <select className="lx-select" name="area" defaultValue={sp.area || ""}>
          <option value="">Any area of law</option>
          {["Civil", "Criminal", "Contract / Commercial", "Property", "Family", "Company", "Tax", "Labour", "Consumer", "Banking"].map((a) => <option key={a}>{a}</option>)}
        </select>
        <button className="lx-btn">Search</button>
      </form>
      <div className="lx-chips" style={{ marginBottom: 14 }}>
        {DOCS.map((d) => <Link key={d} className="lx-chip" href={withParams("/library/templates", { lang }, { q: d })}>{d}</Link>)}
      </div>
      <section className="lx-card lx-card-pad">
        {!data?.length ? <Empty>No templates match.</Empty> : (
          <ul className="lx-list">
            {data.map((t) => (
              <li key={t.template_id}>
                <Link className="lx-row" href={hrefFor.template(t.template_id)}>
                  <span style={{ minWidth: 0 }}>
                    <div className="lx-row-title">{t.name}</div>
                    <div className="lx-row-sub">{[t.builder_document || t.document_type, t.law_area, shortCategory(t.category)].filter(Boolean).join(" · ")}</div>
                  </span>
                  <span className="lx-row-meta">
                    <div className="lx-mono">{t.template_id}</div>
                    <div style={{ marginTop: 4 }}>{t.clause_count || 0} clauses</div>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Pager base="/library/templates" params={params} page={page} per={per} total={count} />
    </>
  );
}
