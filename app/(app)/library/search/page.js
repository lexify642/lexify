import Link from "next/link";
import { db } from "@/lib/library/db";
import { Crumbs, Head, Empty, Marked } from "@/components/library/ui";
import { hrefFor, KIND_LABEL } from "@/lib/library/links";

export const metadata = { title: "Search · LEXIFYI" };
const ORDER = ["section", "act", "offence", "judgment", "term", "maxim", "concept", "template"];
const MORE = {
  section: (q) => `/library/acts?q=${encodeURIComponent(q)}`, judgment: (q) => `/library/judgments?q=${encodeURIComponent(q)}`,
  term: (q) => `/library/dictionary?q=${encodeURIComponent(q)}`, template: (q) => `/library/templates?q=${encodeURIComponent(q)}`,
  offence: (q) => `/library/offences?q=${encodeURIComponent(q)}`, act: (q) => `/library/acts?q=${encodeURIComponent(q)}`,
};

export default async function SearchPage({ searchParams }) {
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const sb = await db();
  const [{ data }, { data: secHits }, { data: clauseHits }] = q ? await Promise.all([
    sb.rpc("lx_search_all", { p_q: q, p_lim: 10 }),
    sb.rpc("lx_search_sections", { p_q: q, p_act: null, p_lim: 10, p_off: 0 }),
    sb.rpc("lx_search_clauses", { p_q: q, p_lang: "English", p_cat: null, p_lim: 6, p_off: 0 }),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];

  const seen = new Set();
  const groups = {};
  (data || []).forEach((r) => { if (!seen.has(r.kind + r.id)) { seen.add(r.kind + r.id); (groups[r.kind] ||= []).push(r); } });
  const snippets = Object.fromEntries((secHits || []).map((h) => [h.section_id, h.snippet]));
  (secHits || []).forEach((h) => {
    if (!seen.has("section" + h.section_id)) { seen.add("section" + h.section_id); (groups.section ||= []).push({ kind: "section", id: h.section_id, title: `${h.act_title} — s. ${h.number}`, subtitle: h.title }); }
  });
  const kinds = ORDER.filter((k) => groups[k]?.length);

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Search" }]} />
      <Head eyebrow="Search everything" title={q ? `Results for “${q}”` : "Search"} />
      <form className="lx-search" action="/library/search">
        <input className="lx-input grow" name="q" defaultValue={q} placeholder="Section, judgment, term, template…" autoFocus />
        <button className="lx-btn">Search</button>
      </form>
      {!q ? <Empty>Type something to search.</Empty> : !kinds.length && !clauseHits?.length ? <Empty>Nothing found for “{q}”.</Empty> : (
        <div className="lx-grid c2">
          {kinds.map((k) => (
            <section key={k} className="lx-card lx-card-pad">
              <h2>{KIND_LABEL[k] || k} <span className="count">{groups[k].length}</span></h2>
              <ul className="lx-list">
                {groups[k].map((r) => (
                  <li key={r.id}>
                    <Link className="lx-row" href={hrefFor[r.kind](r.id)}>
                      <span style={{ minWidth: 0 }}>
                        <div className="lx-row-title">{r.title}</div>
                        <div className="lx-row-sub">{k === "section" && snippets[r.id] ? <Marked text={snippets[r.id]} /> : r.subtitle}</div>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {MORE[k] && <Link className="lx-btn ghost sm" href={MORE[k](q)}>More {(KIND_LABEL[k] || k).toLowerCase()} →</Link>}
            </section>
          ))}
          {clauseHits?.length > 0 && (
            <section className="lx-card lx-card-pad">
              <h2>Clauses <span className="count">{clauseHits[0].total}</span></h2>
              <ul className="lx-list">
                {clauseHits.map((c) => (
                  <li key={c.clause_id}><Link className="lx-row" href={hrefFor.clause(c.clause_id)}><span><div className="lx-row-title">{c.name || c.clause_id}</div><div className="lx-row-sub">{(c.text || "").slice(0, 140)}…</div></span></Link></li>
                ))}
              </ul>
              <Link className="lx-btn ghost sm" href={`/library/clauses?q=${encodeURIComponent(q)}`}>More clauses →</Link>
            </section>
          )}
        </div>
      )}
    </>
  );
}
