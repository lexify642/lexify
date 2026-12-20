import Link from "next/link";
import { db, pageOf } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty, withParams } from "@/components/library/ui";
import { hrefFor } from "@/lib/library/links";

export const metadata = { title: "Clause Bank · LEXIFYI" };
const LANGS = ["English", "Hindi", "Marathi", "Gujarati"];
const CATS = ["INTRODUCTORY CLAUSES", "OPERATIVE CLAUSES", "SUBSTANTIVE CLAUSES", "PLEADING – FACTS & GROUNDS", "PRAYER", "VERIFICATION", "EXECUTION & ATTESTATION", "FORMS & RESOLUTIONS"];

export default async function ClausesPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from } = pageOf(sp, 25);
  const lang = sp.lang || "English";
  const sb = await db();
  const { data, error } = await sb.rpc("lx_search_clauses", { p_q: sp.q || null, p_lang: lang, p_cat: sp.cat || null, p_lim: per, p_off: from });
  const total = data?.[0]?.total || 0;
  const params = { q: sp.q, lang: sp.lang, cat: sp.cat };

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Clause Bank" }]} />
      <Head eyebrow="Drafting" title="Clause Bank" sub="Every clause from the template bank, de-duplicated. Open a clause to see the templates that use it and its versions in other languages." />
      <div className="lx-tabs">
        {LANGS.map((l) => <Link key={l} className={`lx-tab${lang === l ? " on" : ""}`} href={withParams("/library/clauses", { q: sp.q }, { lang: l })}>{l}</Link>)}
      </div>
      <form className="lx-search" action="/library/clauses">
        <input type="hidden" name="lang" value={lang} />
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder={lang === "English" ? 'Words in the clause — "indemnify" arbitration, possession…' : "शब्द / શબ્દ / clause ID"} />
        {lang === "English" && (
          <select className="lx-select" name="cat" defaultValue={sp.cat || ""}><option value="">All categories</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select>
        )}
        <button className="lx-btn">Search</button>
      </form>
      {error && <div className="lx-note">Search failed: {error.message}</div>}
      <section className="lx-card lx-card-pad">
        {!data?.length ? <Empty>{sp.q ? "No clauses match." : "Type a word to search clauses."}</Empty> : (
          <ul className="lx-list">
            {data.map((c) => (
              <li key={c.clause_id}>
                <Link className="lx-row" href={hrefFor.clause(c.clause_id)}>
                  <span style={{ minWidth: 0 }}>
                    <div className="lx-row-title">{c.name || c.type || c.clause_id}</div>
                    <div className="lx-row-sub" style={{ color: "#334155" }}>{(c.text || "").slice(0, 260)}{(c.text || "").length > 260 ? "…" : ""}</div>
                  </span>
                  <span className="lx-row-meta">
                    <div className="lx-mono">{c.clause_id}</div>
                    <div style={{ marginTop: 4 }}>{c.category}</div>
                    {c.risk_level && <span className={`lx-badge ${/high/i.test(c.risk_level) ? "red" : /med/i.test(c.risk_level) ? "amber" : "green"}`} style={{ marginTop: 4 }}>{c.risk_level} risk</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Pager base="/library/clauses" params={params} page={page} per={per} total={total} />
    </>
  );
}
